'use client'
import type { ReactNode } from 'react'
import { Button, smallInputClass } from '@/components/ui/controls'

export function Panel({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {hint && <p className="mt-0.5 text-sm text-slate-600">{hint}</p>}
        </div>
        {action}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

export function Labeled({ label, hint, children, className = '' }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

export function TextInput({ label, hint, value, onChange, placeholder, className }: {
  label: string; hint?: string; value: string; onChange: (value: string) => void; placeholder?: string; className?: string
}) {
  return (
    <Labeled label={label} hint={hint} className={className}>
      <input value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} className={smallInputClass} />
    </Labeled>
  )
}

export function TextArea({ label, hint, value, onChange, rows = 3 }: {
  label: string; hint?: string; value: string; onChange: (value: string) => void; rows?: number
}) {
  return (
    <Labeled label={label} hint={hint}>
      <textarea rows={rows} value={value} onChange={event => onChange(event.target.value)} className={smallInputClass} />
    </Labeled>
  )
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-blue-600" />
      {label}
    </label>
  )
}

export function RowTools({ name, index, count, onMove, onRemove }: {
  name: string; index: number; count: number; onMove: (to: number) => void; onRemove: () => void
}) {
  return (
    <div className="flex shrink-0 gap-1">
      <Button look="quiet" size="sm" disabled={index === 0} aria-label={`Move ${name} up`} onClick={() => onMove(index - 1)}>↑</Button>
      <Button look="quiet" size="sm" disabled={index === count - 1} aria-label={`Move ${name} down`} onClick={() => onMove(index + 1)}>↓</Button>
      <Button look="danger" size="sm" aria-label={`Remove ${name}`} onClick={onRemove}>Remove</Button>
    </div>
  )
}

export function replaceAt<T>(list: T[], index: number, item: T): T[] {
  return list.map((current, i) => (i === index ? item : current))
}

export function removeAt<T>(list: T[], index: number): T[] {
  return list.filter((_item, i) => i !== index)
}

export function moveTo<T>(list: T[], from: number, to: number): T[] {
  const next = removeAt(list, from)
  next.splice(to, 0, list[from])
  return next
}

export const newId = () => crypto.randomUUID().slice(0, 8)
