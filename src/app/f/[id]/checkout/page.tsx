import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { CheckoutClient } from '@/components/flow/CheckoutClient'
import { FlowShell } from '@/components/flow/FlowShell'
import { currentIntake, loadGuidedForm, logEvent, passedIntake } from '@/lib/flow/intake'

export const metadata: Metadata = { title: 'Choose a package', robots: { index: false } }

export default async function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  const form = await loadGuidedForm((await params).id)
  if (!form) notFound()

  // Checked on the server before a single package is read, so nothing about checkout is ever sent to a stopped visitor.
  if (!(await passedIntake(form))) {
    const attempt = await currentIntake(form.id)
    if (attempt) await logEvent(form.id, attempt.id, 'checkout_refused', 'Opened the checkout address without a passed check')
    redirect(`/f/${form.id}`)
  }

  const { products, currency, disclaimer } = form.schema.flow
  return (
    <FlowShell title={form.title} stage="Choose" disclaimer={disclaimer}>
      <CheckoutClient formId={form.id} currency={currency}
        products={products.map(({ id, kind, name, description, price }) => ({ id, kind, name, description, price }))} />
    </FlowShell>
  )
}
