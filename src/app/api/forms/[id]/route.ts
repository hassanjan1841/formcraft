import { and, asc, count, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb, schema } from '@/db'
import { currentUserId } from '@/lib/auth'
import { checkFlow } from '@/lib/flow/readiness'
import { flowSchema } from '@/lib/flow/schema'
import { simpleFields } from '@/lib/form-fields'
import { fail, readBody } from '@/lib/http'

type Context = { params: Promise<{ id: string }> }
const { forms, submissions, templates, users } = schema

const update = z.object({
  title: z.string().trim().min(1).max(200),
  schema: z.object({ fields: simpleFields, flow: flowSchema.optional() }),
  published: z.boolean()
})

async function details(userId: string) {
  const user = await getDb().query.users.findFirst({ where: eq(users.id, userId), columns: { stripeSecretKey: true } })
  return { stripeConnected: !!user?.stripeSecretKey }
}

const templateList = (formId: string) => getDb().query.templates.findMany({
  where: eq(templates.formId, formId), orderBy: asc(templates.createdAt),
  columns: { id: true, name: true, kind: true, fields: true, mapping: true }
})

export async function GET(_req: Request, { params }: Context) {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  const { id } = await params
  const form = await getDb().query.forms.findFirst({ where: and(eq(forms.id, id), eq(forms.userId, userId)) })
  if (!form) return fail('Not found', 404)
  const [{ total }] = await getDb().select({ total: count() }).from(submissions).where(eq(submissions.formId, id))
  return NextResponse.json({
    ...form, submissionsCount: total,
    ...(form.schema.flow && { templates: await templateList(id), ...(await details(userId)) })
  })
}

export async function PUT(req: Request, { params }: Context) {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  const { id } = await params
  const body = await readBody(req, update)
  if (!body) return fail('Something in this form is not filled in correctly.', 422)

  if (body.published && body.schema.flow) {
    const problems = checkFlow(body.schema.flow, await templateList(id), (await details(userId)).stripeConnected)
    if (problems.length > 0) return fail('A few things are missing before this can go live.', 422, { problems })
  }
  const [saved] = await getDb().update(forms).set(body)
    .where(and(eq(forms.id, id), eq(forms.userId, userId))).returning({ id: forms.id })
  return saved ? NextResponse.json({ success: true }) : fail('Not found', 404)
}

export async function DELETE(_req: Request, { params }: Context) {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  await getDb().delete(forms).where(and(eq(forms.id, (await params).id), eq(forms.userId, userId)))
  return NextResponse.json({ success: true })
}
