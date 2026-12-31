import { and, eq, gt } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb, schema } from '@/db'
import { hashToken } from '@/lib/crypto'
import { heavyWork } from '@/lib/env'
import { fail, isForeignOrigin, readBody } from '@/lib/http'

const setup = z.object({ token: z.string().min(20).max(100), password: z.string().min(8).max(200) })

/** The owner of a prepared account chooses its password. The link works once. */
export async function POST(req: Request) {
  if (isForeignOrigin(req)) return fail('Not allowed', 403)
  const body = await readBody(req, setup)
  if (!body) return fail('Use a password of at least 8 characters.', 422)
  const { users } = schema
  const match = and(eq(users.setupTokenHash, await hashToken(body.token)), gt(users.setupExpiresAt, new Date()))
  const user = await getDb().query.users.findFirst({ where: match, columns: { id: true, email: true } })
  if (!user) return fail('This link has expired or was already used.', 410)
  const passwordHash = await heavyWork(`setup:${user.id}`).hashPassword(body.password)
  await getDb().update(users).set({ passwordHash, setupTokenHash: null, setupExpiresAt: null }).where(match)
  return NextResponse.json({ email: user.email })
}
