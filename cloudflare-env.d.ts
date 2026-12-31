/// <reference types="@cloudflare/workers-types" />

interface CloudflareEnv {
  DB: D1Database
  ASSETS: Fetcher
  HEAVY_WORK: DurableObjectNamespace
  AUTH_SECRET: string
  ENCRYPTION_KEY: string
  STRIPE_API_BASE?: string
}
