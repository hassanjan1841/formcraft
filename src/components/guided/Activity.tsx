'use client'
import { useEffect, useState } from 'react'
import { Notice } from '@/components/ui/controls'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/money'
import { Panel } from './parts'

interface Data {
  totals: Record<string, number>
  orders: { id: string; email: string; product: string; amount: number; currency: string; status: 'pending' | 'paid' | 'free'; completedAt: string | null; createdAt: string }[]
  events: { id: string; type: string; detail: string; createdAt: string }[]
}

const eventNames: Record<string, string> = {
  started: 'Started the questions', cautioned: 'Got a yellow warning', acknowledged: 'Accepted the warning', blocked: 'Stopped by a red answer',
  passed: 'Passed every question', checkout_refused: 'Refused at checkout', ordered: 'Placed an order', paid: 'Paid', completed: 'Finished the documents'
}

const time = (value: string) => new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })

export function Activity({ formId }: { formId: string }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<Data>(`/api/forms/${formId}/activity`).then(result => result.ok ? setData(result.data) : setError(result.data.error ?? 'Could not load.'))
  }, [formId])

  if (error) return <Notice tone="red">{error}</Notice>
  if (!data) return <p className="text-sm text-slate-600">Loading…</p>
  const figures = [['Started', 'started'], ['Stopped', 'blocked'], ['Passed', 'passed'], ['Orders', 'ordered'], ['Refused at checkout', 'checkout_refused']]
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-5">
        {figures.map(([label, key]) => (
          <div key={key} className="bg-white p-4">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{data.totals[key] ?? 0}</dd>
          </div>
        ))}
      </dl>
      <Panel title="Orders">
        {data.orders.length === 0 ? <p className="text-sm text-slate-600">No orders yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500"><tr>{['When', 'Email', 'Package', 'Amount', 'Payment', 'Documents'].map(h => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {data.orders.map(order => (
                  <tr key={order.id}>
                    <td className="whitespace-nowrap py-2 pr-4">{time(order.createdAt)}</td>
                    <td className="py-2 pr-4">{order.email}</td>
                    <td className="py-2 pr-4">{order.product}</td>
                    <td className="py-2 pr-4 tabular-nums">{formatMoney(order.amount, order.currency)}</td>
                    <td className="py-2 pr-4">{order.status === 'pending' ? 'Not paid' : order.status === 'paid' ? 'Paid' : 'Free'}</td>
                    <td className="py-2">{order.completedAt ? 'Finished' : 'Not finished'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel title="Latest events">
        {data.events.length === 0 ? <p className="text-sm text-slate-600">Nothing has happened yet.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {data.events.map(event => (
              <li key={event.id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2">
                <span className="text-slate-800">{eventNames[event.type] ?? event.type}{event.detail && <span className="text-slate-500">: {event.detail}</span>}</span>
                <time className="text-slate-500">{time(event.createdAt)}</time>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
