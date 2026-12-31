import { getCloudflareContext } from '@opennextjs/cloudflare'
import type { HeavyWorkApi } from '@/lib/flow/worker-client'

/** `lane` spreads work over separate objects, so one long job never holds up another visitor's. */
export function heavyWork(lane: string): HeavyWorkApi {
  const { HEAVY_WORK } = getCloudflareContext().env
  return HEAVY_WORK.get(HEAVY_WORK.idFromName(lane)) as unknown as HeavyWorkApi
}

export function secret(name: 'AUTH_SECRET' | 'ENCRYPTION_KEY'): string {
  const value = getCloudflareContext().env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

/** Points the Stripe client at a local stand-in during automated tests. Never set in production. */
export function stripeApiBase(): string | undefined {
  return getCloudflareContext().env.STRIPE_API_BASE
}
