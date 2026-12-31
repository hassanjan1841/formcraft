import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { getDb, schema } from '@/db'
import { settle } from '@/lib/flow/orders'
import { fail } from '@/lib/http'
import { ownerStripe } from '@/lib/stripe'

export async function POST(req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const stripe = await ownerStripe((await params).userId)
  const signature = req.headers.get('stripe-signature')
  if (!stripe?.webhookSecret || !signature) return fail('Not found', 404)

  let event: Stripe.Event
  try {
    event = await stripe.client.webhooks.constructEventAsync(
      await req.text(), signature, stripe.webhookSecret, undefined, Stripe.createSubtleCryptoProvider()
    )
  } catch {
    return fail('Bad signature', 400)
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object
    const order = await getDb().query.orders.findFirst({ where: eq(schema.orders.stripeSessionId, session.id) })
    if (order) await settle(order, session)
  }
  return NextResponse.json({ received: true })
}
