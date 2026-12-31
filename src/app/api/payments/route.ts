import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { z } from 'zod'
import { getDb, schema } from '@/db'
import { currentUserId } from '@/lib/auth'
import { decrypt, encrypt } from '@/lib/crypto'
import { fail, isForeignOrigin, readBody } from '@/lib/http'
import { stripeClient } from '@/lib/stripe'

// rkcs_ is the key of a Stripe sandbox made from the command line.
const connect = z.object({ secretKey: z.string().trim().regex(/^(sk|rk|rkcs)_(test|live)_\w{8,}$/) })
const { users } = schema

export async function GET() {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  const user = await getDb().query.users.findFirst({ where: eq(users.id, userId) })
  if (!user?.stripeSecretKey) return NextResponse.json({ connected: false })
  const key = await decrypt(user.stripeSecretKey)
  return NextResponse.json({
    connected: true, mode: key.includes('_test_') ? 'test' : 'live', ending: key.slice(-4), webhook: !!user.stripeWebhookSecret
  })
}

/** Checks the key with Stripe, sets up the webhook in that account, and stores both encrypted. */
export async function PUT(req: Request) {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  if (isForeignOrigin(req)) return fail('Not allowed', 403)
  const body = await readBody(req, connect)
  if (!body) return fail('That does not look like a Stripe secret key. It starts with sk_test_ or sk_live_.', 422)

  const stripe = stripeClient(body.secretKey)
  const url = `${new URL(req.url).origin}/api/stripe/webhook/${userId}`
  let webhookSecret: string | null = null
  try {
    const existing = await stripe.webhookEndpoints.list({ limit: 100 })
    // Stripe shows a webhook's secret only once, so an older one for this address is replaced.
    for (const endpoint of existing.data.filter(e => e.url === url)) await stripe.webhookEndpoints.del(endpoint.id)
    const created = await stripe.webhookEndpoints.create({
      url, enabled_events: ['checkout.session.completed', 'checkout.session.async_payment_succeeded'], description: 'FormCraft'
    })
    webhookSecret = created.secret ?? null
  } catch (error) {
    if (error instanceof Stripe.errors.StripeAuthenticationError) return fail('Stripe did not accept that key.', 422)
    // A restricted key may not manage webhooks. Orders are still confirmed with Stripe when the buyer returns.
    if (!(error instanceof Stripe.errors.StripePermissionError)) return fail('Stripe could not be reached. Please try again.', 502)
  }
  await getDb().update(users).set({
    stripeSecretKey: await encrypt(body.secretKey),
    stripeWebhookSecret: webhookSecret && await encrypt(webhookSecret)
  }).where(eq(users.id, userId))
  return NextResponse.json({ connected: true, webhook: !!webhookSecret })
}

export async function DELETE() {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  await getDb().update(users).set({ stripeSecretKey: null, stripeWebhookSecret: null }).where(eq(users.id, userId))
  return NextResponse.json({ connected: false })
}
