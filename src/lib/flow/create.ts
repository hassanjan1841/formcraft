import { eq } from 'drizzle-orm'
import { getDb, schema } from '@/db'
import { heavyWork } from '@/lib/env'
import { starters, type StarterName } from '@/starters'
import type { Flow } from '@/types/flow'

const { forms, templates } = schema

function withDocumentIds(flow: Flow, ids: Map<string, string>): Flow {
  return {
    ...flow,
    products: flow.products.map(product => product.documentIds
      ? { ...product, documentIds: product.documentIds.flatMap(id => ids.get(id) ?? []) }
      : product)
  }
}

export async function createGuidedForm(userId: string, name: StarterName): Promise<string> {
  const starter = starters[name]
  const formId = crypto.randomUUID()
  const ids = new Map(starter.templates.map(template => [template.ref, crypto.randomUUID()]))
  const rows = await Promise.all(starter.templates.map(async (template, index) => {
    const file = Buffer.from(template.base64, 'base64')
    const fields = await heavyWork(`upload:${userId}`).readFields(template.kind, new Uint8Array(file))
    const mapping = template.kind === 'docx'
      ? Object.fromEntries(fields.map(field => [field.name, `{${field.name}}`]))
      : template.mapping
    // One millisecond apart, so the documents keep the order they were written in.
    return { id: ids.get(template.ref)!, formId, name: template.name, kind: template.kind, file, fields, mapping, createdAt: new Date(Date.now() + index) }
  }))
  const db = getDb()
  await db.insert(forms).values({ id: formId, userId, title: starter.title, schema: { fields: [], flow: withDocumentIds(starter.flow, ids) } })
  for (const row of rows) await db.insert(templates).values(row)
  return formId
}

export async function copyForm(original: typeof forms.$inferSelect): Promise<string> {
  const db = getDb()
  const formId = crypto.randomUUID()
  const documents = await db.query.templates.findMany({ where: eq(templates.formId, original.id) })
  const ids = new Map(documents.map(document => [document.id, crypto.randomUUID()]))
  const { flow } = original.schema
  await db.insert(forms).values({
    id: formId, userId: original.userId, title: `${original.title} (copy)`,
    schema: flow ? { ...original.schema, flow: withDocumentIds(flow, ids) } : original.schema
  })
  for (const document of documents) {
    await db.insert(templates).values({ ...document, id: ids.get(document.id)!, formId, file: Buffer.from(document.file) })
  }
  return formId
}
