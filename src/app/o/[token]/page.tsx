import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FlowShell } from '@/components/flow/FlowShell'
import { InterviewClient } from '@/components/flow/InterviewClient'
import { PaymentPending } from '@/components/flow/PaymentPending'
import { buttonClass } from '@/components/ui/controls'
import { firstIncompleteStep } from '@/lib/flow/interview'
import { findOrder, orderTemplates, refreshPayment } from '@/lib/flow/orders'

export const metadata: Metadata = { title: 'Your order', robots: { index: false }, referrer: 'no-referrer' }

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const found = await findOrder(token)
  if (!found) notFound()
  const { order, form } = found
  const { flow } = form.schema

  const unlocked = await refreshPayment(order, form.userId).catch(() => false)
  if (!unlocked) {
    return <FlowShell title={form.title} stage="Choose" disclaimer={flow.disclaimer}><PaymentPending formId={form.id} /></FlowShell>
  }

  if (order.product.kind === 'service') {
    return (
      <FlowShell title={form.title} disclaimer={flow.disclaimer}>
        <div className="space-y-6">
          <h1 className="text-2xl font-semibold text-slate-900 sm:text-3xl">{order.product.name}</h1>
          <p className="text-lg leading-relaxed text-slate-600">{order.product.description}</p>
          <a href={order.product.bookingUrl} target="_blank" rel="noreferrer" className={buttonClass('primary')}>Open the booking page</a>
        </div>
      </FlowShell>
    )
  }

  const documents = (await orderTemplates(order)).map(({ id, name, kind }) => ({ id, name, kind }))
  const next = firstIncompleteStep(flow.interview, order.values)
  return (
    <InterviewClient token={token} title={form.title} productName={order.product.name} disclaimer={flow.disclaimer}
      steps={flow.interview} saved={order.values} startAt={next} documents={documents} hasInstructions={!!flow.instructions.trim()} />
  )
}
