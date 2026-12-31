import { cache } from 'react'
import type { Metadata } from 'next'
import { eq } from 'drizzle-orm'
import { notFound, redirect } from 'next/navigation'
import { FlowShell } from '@/components/flow/FlowShell'
import { GateClient } from '@/components/flow/GateClient'
import { PublicFormClient } from '@/components/form/PublicFormClient'
import { getDb, schema } from '@/db'
import { currentIntake, intakeView } from '@/lib/flow/intake'

type Props = { params: Promise<{ id: string }> }

const findForm = cache(async (id: string) => {
  const form = await getDb().query.forms.findFirst({ where: eq(schema.forms.id, id) })
  return form?.published ? form : null
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const form = await findForm((await params).id)
  return form ? { title: form.title, description: form.schema.flow?.gate.intro } : {}
}

export default async function PublicFormPage({ params }: Props) {
  const form = await findForm((await params).id)
  if (!form) notFound()
  const { flow, fields } = form.schema
  if (!flow) return <PublicFormClient form={{ id: form.id, title: form.title, schema: { fields } }} />

  const view = intakeView(flow.gate, await currentIntake(form.id))
  if (view.step === 'passed') redirect(`/f/${form.id}/checkout`)
  const { heading, intro, startLabel } = flow.gate
  return (
    <FlowShell title={form.title} disclaimer={flow.disclaimer}>
      <GateClient formId={form.id} heading={heading} intro={intro} startLabel={startLabel} initial={view} />
    </FlowShell>
  )
}
