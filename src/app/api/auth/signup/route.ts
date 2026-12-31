import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb, schema } from '@/db'
import { heavyWork } from '@/lib/env'
import { fail, isForeignOrigin, readBody } from '@/lib/http'
import { clientIp, withinLimit } from '@/lib/rate-limit'

const account = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(200)
})

export async function POST(req: Request) {
  if (isForeignOrigin(req)) return fail('Not allowed', 403)
  const body = await readBody(req, account)
  if (!body) return fail('Use a valid email and a password of at least 8 characters.', 422)
  const ip = clientIp(req.headers)
  if (!(await withinLimit(`signup:${ip}`, 10, 60 * 60))) return fail('Too many attempts. Please try again in an hour.', 429)

  const passwordHash = await heavyWork(`signup:${ip}`).hashPassword(body.password)
  const created = await getDb().insert(schema.users).values({ email: body.email, passwordHash })
    .onConflictDoNothing().returning({ id: schema.users.id })
  return created.length ? NextResponse.json({ success: true }) : fail('That email already has an account.', 409)
}
