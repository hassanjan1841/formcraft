import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb, schema } from '@/db'
import { fieldProblem } from '@/lib/form-fields'
import { fail, readBody } from '@/lib/http'
import { clientIp, withinLimit } from '@/lib/rate-limit'

const answers = z.object({ data: z.record(z.string().max(64), z.union([z.string().max(5000), z.boolean()])) })

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const form = await getDb().query.forms.findFirst({ where: eq(schema.forms.id, id) })
  if (!form?.published || form.schema.flow) return fail('Form not found', 404)
  const body = await readBody(req, answers)
  if (!body) return fail('That response was not understood.', 400)

  const errors = Object.fromEntries(form.schema.fields.flatMap(field => {
    const problem = fieldProblem(field, body.data[field.id])
    return problem ? [[field.id, problem]] : []
  }))
  if (Object.keys(errors).length > 0) return fail('Please check the marked answers.', 422, { errors })
  if (!(await withinLimit(`submit:${clientIp(req.headers)}`, 60, 60 * 60))) return fail('Please try again in an hour.', 429)

  const known = form.schema.fields.filter(field => body.data[field.id] !== undefined)
  await getDb().insert(schema.submissions).values({
    formId: id, data: Object.fromEntries(known.map(field => [field.id, body.data[field.id]]))
  })
  return NextResponse.json({ success: true })
}
