import { sql } from 'drizzle-orm'
import { getDb, schema } from '@/db'

/** Counts one attempt and says whether it is still within the limit. */
export async function withinLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const now = Date.now()
  const resetsAt = new Date(now + windowSeconds * 1000)
  const { rateLimits } = schema
  const [row] = await getDb().insert(rateLimits).values({ key, count: 1, resetsAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetsAt} < ${now} then 1 else ${rateLimits.count} + 1 end`,
        resetsAt: sql`case when ${rateLimits.resetsAt} < ${now} then ${resetsAt.getTime()} else ${rateLimits.resetsAt} end`
      }
    })
    .returning({ count: rateLimits.count })
  return row.count <= limit
}

export function clientIp(headers: Headers): string {
  return headers.get('cf-connecting-ip') ?? 'unknown'
}
