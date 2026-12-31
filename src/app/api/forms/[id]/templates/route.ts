import { and, count, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb, schema } from '@/db'
import { currentUserId } from '@/lib/auth'
import { heavyWork } from '@/lib/env'
import { suggestMapping } from '@/lib/flow/mapping'
import { fail } from '@/lib/http'

/** A D1 row holds at most 2 MB. */
const MAX_BYTES = 1_500_000
const MAX_TEMPLATES = 20

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  const { id } = await params
  const { forms, templates } = schema
  const form = await getDb().query.forms.findFirst({ where: and(eq(forms.id, id), eq(forms.userId, userId)) })
  if (!form?.schema.flow) return fail('Not found', 404)
  const [{ total }] = await getDb().select({ total: count() }).from(templates).where(eq(templates.formId, id))
  if (total >= MAX_TEMPLATES) return fail(`A form can hold ${MAX_TEMPLATES} documents.`, 422)

  const file = (await req.formData().catch(() => null))?.get('file')
  if (!(file instanceof File)) return fail('Choose a PDF or Word file.', 422)
  if (file.size > MAX_BYTES) return fail('That file is over 1.5 MB.', 413)
  const bytes = new Uint8Array(await file.arrayBuffer())
  const starts = (text: string) => [...text].every((char, i) => bytes[i] === char.charCodeAt(0))
  const kind = starts('%PDF-') ? 'pdf' : starts('PK') && /\.docx$/i.test(file.name) ? 'docx' : null
  if (!kind) return fail('Only PDF and Word (.docx) files work here.', 415)

  const fields = await heavyWork(`upload:${userId}`).readFields(kind, bytes).catch(() => null)
  if (!fields) return fail('That file could not be opened. It may be damaged or locked with a password.', 422)
  if (fields.length === 0) {
    return fail(kind === 'pdf'
      ? 'That PDF has no fillable fields. Add form fields in Acrobat or another PDF editor first.'
      : 'That Word file has no placeholders such as {client_name}.', 422)
  }
  const keys = form.schema.flow.interview.flatMap(step => step.fields.map(field => field.key))
  const [saved] = await getDb().insert(templates).values({
    formId: id, name: file.name.replace(/\.(pdf|docx)$/i, '').slice(0, 120), kind, file: Buffer.from(bytes), fields,
    mapping: kind === 'pdf' ? suggestMapping(fields, keys) : Object.fromEntries(fields.map(f => [f.name, `{${f.name}}`]))
  }).returning({ id: templates.id, name: templates.name, kind: templates.kind, fields: templates.fields, mapping: templates.mapping })
  return NextResponse.json(saved)
}
