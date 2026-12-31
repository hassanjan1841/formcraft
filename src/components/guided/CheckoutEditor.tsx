'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Button, Notice, smallInputClass } from '@/components/ui/controls'
import type { Flow, Product, TemplateInfo } from '@/types/flow'
import { Labeled, moveTo, newId, Panel, removeAt, replaceAt, RowTools, TextArea, TextInput, Toggle } from './parts'

const currencies = ['usd', 'cad', 'gbp', 'eur', 'aud']

export function CheckoutEditor({ flow, documents, onChange }: { flow: Flow; documents: TemplateInfo[]; onChange: (flow: Flow) => void }) {
  const { products } = flow
  const set = (next: Product[]) => onChange({ ...flow, products: next })
  return (
    <div className="space-y-5">
      <Notice tone="amber">
        Paid packages use your own Stripe account. <Link href="/dashboard/payments" className="font-medium underline">Connect it under Payments</Link>. Free ones work without it.
      </Notice>
      <Panel title="Packages and services" hint="Only visitors who pass every question see these."
        action={
          <Labeled label="Currency">
            <select value={flow.currency} className={smallInputClass} onChange={event => onChange({ ...flow, currency: event.target.value })}>
              {currencies.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
            </select>
          </Labeled>
        }>
        {products.length === 0 && <p className="text-sm text-slate-600">Nothing to choose yet. Add a document package or a service.</p>}
        <ul className="space-y-4">
          {products.map((product, index) => (
            <li key={product.id} className="space-y-4 rounded-lg border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-900">{product.kind === 'documents' ? 'Document package' : 'Service'}</span>
                <RowTools name={product.name || 'package'} index={index} count={products.length}
                  onMove={to => set(moveTo(products, index, to))} onRemove={() => set(removeAt(products, index))} />
              </div>
              <ProductFields product={product} documents={documents} onChange={next => set(replaceAt(products, index, next))} />
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button look="secondary" size="sm" onClick={() => set([...products, { id: newId(), kind: 'documents', name: '', description: '', price: 0, documentIds: documents.map(d => d.id) }])}>Add a document package</Button>
          <Button look="secondary" size="sm" onClick={() => set([...products, { id: newId(), kind: 'service', name: '', description: '', price: 0, bookingUrl: '' }])}>Add a service</Button>
        </div>
      </Panel>
    </div>
  )
}

function ProductFields({ product, documents, onChange }: { product: Product; documents: TemplateInfo[]; onChange: (product: Product) => void }) {
  const [price, setPrice] = useState((product.price / 100).toString())
  const chosen = product.documentIds ?? []
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <TextInput label="Name" value={product.name} onChange={name => onChange({ ...product, name })} />
        <Labeled label="Price" hint="0 makes it free">
          <input inputMode="decimal" value={price} className={`${smallInputClass} tabular-nums`} onChange={event => {
            setPrice(event.target.value)
            const amount = Math.round(Number(event.target.value) * 100)
            if (Number.isFinite(amount) && amount >= 0) onChange({ ...product, price: amount })
          }} />
        </Labeled>
      </div>
      <TextArea label="Description" rows={2} value={product.description} onChange={description => onChange({ ...product, description })} />
      {product.kind === 'service' ? (
        <TextInput label="Booking link, shown after payment" placeholder="https://" value={product.bookingUrl ?? ''} onChange={bookingUrl => onChange({ ...product, bookingUrl })} />
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium text-slate-700">Documents in this package</legend>
          {documents.length === 0 && <p className="text-sm text-slate-600">Upload templates under Documents first.</p>}
          {documents.map(document => (
            <Toggle key={document.id} label={document.name} checked={chosen.includes(document.id)}
              onChange={checked => onChange({ ...product, documentIds: checked ? [...chosen, document.id] : chosen.filter(id => id !== document.id) })} />
          ))}
        </fieldset>
      )}
    </>
  )
}
