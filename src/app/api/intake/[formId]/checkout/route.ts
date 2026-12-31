import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb, schema } from '@/db'
import { currentIntake, loadGuidedForm, logEvent, passedIntake } from '@/lib/flow/intake'
import { createOrder } from '@/lib/flow/orders'
import { fail, isForeignOrigin, readBody } from '@/lib/http'
import { clientIp, withinLimit } from '@/lib/rate-limit'
import { ownerStripe } from '@/lib/stripe'

const purchase = z.object({ productId: z.string().max(64), email: z.string().email().max(200) })

export async function POST(req: Request, { params }: { params: Promise<{ formId: string }> }) {
  if (isForeignOrigin(req)) return fail('Not allowed', 403)
  const form = await loadGuidedForm((await params).formId)
  if (!form) return fail('Form not found', 404)

  // The gate comes before anything else, so a refused visitor learns nothing about the packages.
  const intake = await passedIntake(form)
  if (!intake) {
    const attempt = await currentIntake(form.id)
    if (attempt) await logEvent(form.id, attempt.id, 'checkout_refused', 'Order request without a passed check')
    return fail('Checkout is not available.', 403)
  }

  const body = await readBody(req, purchase)
  if (!body) return fail('Please enter a valid email address.', 422)
  const product = form.schema.flow.products.find(p => p.id === body.productId)
  if (!product) return fail('That package is no longer available.', 404)
  if (!(await withinLimit(`order:${clientIp(req.headers)}`, 30, 60 * 60))) {
    return fail('Too many attempts. Please try again in an hour.', 429)
  }

  if (product.price === 0) {
    const { token } = await createOrder(form, intake, product, body.email)
    return NextResponse.json({ url: `/o/${token}` })
  }

  const stripe = await ownerStripe(form.userId)
  if (!stripe) return fail('Payments are not open yet for this package.', 503)

  const { order, token } = await createOrder(form, intake, product, body.email)
  const origin = new URL(req.url).origin
  try {
    const session = await stripe.client.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: order.id,
      customer_email: body.email,
      metadata: { order_id: order.id, form_id: form.id },
      line_items: [{
        quantity: 1,
        price_data: {
          currency: order.currency,
          unit_amount: order.amount,
          product_data: { name: product.name, ...(product.description && { description: product.description }) }
        }
      }],
      success_url: `${origin}/o/${token}`,
      cancel_url: `${origin}/f/${form.id}/checkout`
    }, { idempotencyKey: `order-${order.id}` })
    if (!session.url) throw new Error('Stripe returned no payment page')
    await getDb().update(schema.orders).set({ stripeSessionId: session.id }).where(eq(schema.orders.id, order.id))
    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Stripe checkout failed', error instanceof Error ? error.message : error)
    return fail('The payment page could not be opened. You have not been charged.', 502)
  }
}
