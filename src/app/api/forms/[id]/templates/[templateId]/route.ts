import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb, schema } from '@/db'
import { currentUserId } from '@/lib/auth'
import { fail, readBody } from '@/lib/http'

type Context = { params: Promise<{ id: string; templateId: string }> }
const { forms, templates } = schema

const update = z.object({
  name: z.string().trim().min(1).max(120),
  mapping: z.record(z.string().max(300), z.string().max(500))
})

async function owned({ params }: Context) {
  const userId = await currentUserId()
  if (!userId) return null
  const { id, templateId } = await params
  const form = await getDb().query.forms.findFirst({ where: and(eq(forms.id, id), eq(forms.userId, userId)), columns: { id: true } })
  return form ? and(eq(templates.id, templateId), eq(templates.formId, form.id)) : null
}

export async function PUT(req: Request, context: Context) {
  const where = await owned(context)
  if (!where) return fail('Not found', 404)
  const body = await readBody(req, update)
  if (!body) return fail('Something in this document is not filled in correctly.', 422)
  await getDb().update(templates).set(body).where(where)
  return NextResponse.json({ success: true })
}

export async function DELETE(_req: Request, context: Context) {
  const where = await owned(context)
  if (!where) return fail('Not found', 404)
  await getDb().delete(templates).where(where)
  return NextResponse.json({ success: true })
}
