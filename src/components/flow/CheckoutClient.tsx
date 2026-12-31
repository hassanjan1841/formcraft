'use client'
import { useState } from 'react'
import { Button, inputClass, Notice } from '@/components/ui/controls'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/money'
import type { Product } from '@/types/flow'

type Offer = Pick<Product, 'id' | 'kind' | 'name' | 'description' | 'price'>

export function CheckoutClient({ formId, currency, products }: { formId: string; currency: string; products: Offer[] }) {
  const [selected, setSelected] = useState(products[0]?.id ?? '')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const product = products.find(p => p.id === selected)
  const groups = [
    { title: 'Documents', items: products.filter(p => p.kind === 'documents') },
    { title: 'Services', items: products.filter(p => p.kind === 'service') }
  ].filter(group => group.items.length > 0)

  async function order(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { ok, data } = await api<{ url: string }>(`/api/intake/${formId}/checkout`, 'POST', { productId: selected, email })
    if (ok) return window.location.assign(data.url)
    setError(data.error ?? 'Something went wrong. You have not been charged.')
    setBusy(false)
  }

  return (
    <form onSubmit={order} className="space-y-8">
      <div className="space-y-3">
        <h1 className="text-balance text-2xl font-semibold leading-snug text-slate-900 sm:text-3xl">Your case qualifies. What do you need?</h1>
        <p className="text-lg text-slate-600">Pick one to continue.</p>
      </div>
      {groups.map(group => (
        <fieldset key={group.title} className="space-y-3">
          <legend className="mb-3 text-sm font-medium text-slate-500">{group.title}</legend>
          {group.items.map(item => (
            <label key={item.id} className="flex cursor-pointer gap-4 rounded-xl border border-slate-300 bg-white p-5 transition-colors hover:border-blue-600 has-checked:border-blue-600 has-checked:ring-1 has-checked:ring-blue-600">
              <input type="radio" name="product" value={item.id} checked={selected === item.id} onChange={() => setSelected(item.id)} className="mt-1.5 size-4 shrink-0 accent-blue-600" />
              <span className="flex-1 space-y-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="text-lg font-semibold text-slate-900">{item.name}</span>
                  <span className="text-lg font-semibold tabular-nums text-slate-900">{formatMoney(item.price, currency)}</span>
                </span>
                <span className="block leading-relaxed text-slate-600">{item.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ))}
      <label className="block space-y-2">
        <span className="block font-medium text-slate-900">Your email</span>
        <input type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className={inputClass} />
      </label>
      {error && <Notice tone="red">{error}</Notice>}
      <Button type="submit" disabled={busy || !product} className="w-full sm:w-auto">
        {busy ? 'One moment…' : !product || product.price === 0 ? 'Continue' : `Pay ${formatMoney(product.price, currency)} with Stripe`}
      </Button>
    </form>
  )
}
