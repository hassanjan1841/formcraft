import { and, desc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb, schema } from '@/db'
import { currentUserId } from '@/lib/auth'
import { createGuidedForm, copyForm } from '@/lib/flow/create'
import { simpleFields } from '@/lib/form-fields'
import { fail, readBody } from '@/lib/http'

const create = z.discriminatedUnion('action', [
  z.object({ action: z.literal('duplicate'), formId: z.string() }),
  z.object({ action: z.literal('guided'), starter: z.enum(['blank', 'waiver-of-service']) }),
  z.object({
    action: z.literal('create'), title: z.string().trim().min(1).max(200),
    schema: z.object({ fields: simpleFields }), published: z.boolean().default(false)
  })
])

export async function GET() {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  const { forms } = schema
  return NextResponse.json(await getDb().query.forms.findMany({
    where: eq(forms.userId, userId), orderBy: desc(forms.updatedAt)
  }))
}

export async function POST(req: Request) {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  const body = await readBody(req, create)
  if (!body) return fail('Please give the form a title.', 422)
  const { forms } = schema

  if (body.action === 'guided') return NextResponse.json({ id: await createGuidedForm(userId, body.starter) })
  if (body.action === 'duplicate') {
    const original = await getDb().query.forms.findFirst({ where: and(eq(forms.id, body.formId), eq(forms.userId, userId)) })
    if (!original) return fail('Form not found', 404)
    return NextResponse.json({ id: await copyForm(original) })
  }
  const [form] = await getDb().insert(forms)
    .values({ userId, title: body.title, schema: body.schema, published: body.published }).returning({ id: forms.id })
  return NextResponse.json(form)
}
