import { and, asc, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { SimpleBuilder } from '@/components/builder/SimpleBuilder'
import { GuidedBuilder } from '@/components/guided/GuidedBuilder'
import { getDb, schema } from '@/db'
import { currentUserId } from '@/lib/auth'

export default async function EditFormPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const userId = await currentUserId()
  if (!userId) notFound()
  const { forms, templates } = schema
  const form = await getDb().query.forms.findFirst({ where: and(eq(forms.id, id), eq(forms.userId, userId)) })
  if (!form) notFound()
  if (!form.schema.flow) return <SimpleBuilder formId={id} />

  const documents = await getDb().query.templates.findMany({
    where: eq(templates.formId, id), orderBy: asc(templates.createdAt),
    columns: { id: true, name: true, kind: true, fields: true, mapping: true }
  })
  return <GuidedBuilder formId={id} title={form.title} published={form.published} flow={form.schema.flow} documents={documents} />
}
