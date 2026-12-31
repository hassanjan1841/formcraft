import { eq } from 'drizzle-orm'
import Stripe from 'stripe'
import { getDb, schema } from '@/db'
import { decrypt } from '@/lib/crypto'
import { stripeApiBase } from '@/lib/env'

export function stripeClient(secretKey: string): Stripe {
  const base = stripeApiBase()
  const local = base ? new URL(base) : null
  return new Stripe(secretKey, {
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 1,
    ...(local && { host: local.hostname, port: local.port, protocol: local.protocol === 'http:' ? 'http' as const : 'https' as const })
  })
}

/** The form owner's own Stripe account, or null when they have not connected one. */
export async function ownerStripe(userId: string) {
  const user = await getDb().query.users.findFirst({
    where: eq(schema.users.id, userId),
    columns: { stripeSecretKey: true, stripeWebhookSecret: true }
  })
  if (!user?.stripeSecretKey) return null
  return {
    client: stripeClient(await decrypt(user.stripeSecretKey)),
    webhookSecret: user.stripeWebhookSecret ? await decrypt(user.stripeWebhookSecret) : null
  }
}
