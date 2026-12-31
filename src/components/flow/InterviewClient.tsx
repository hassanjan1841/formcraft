'use client'
import { useRef, useState } from 'react'
import { FlowShell } from './FlowShell'
import { Button, buttonClass, inputClass, Notice } from '@/components/ui/controls'
import { api } from '@/lib/api'
import { asText } from '@/lib/flow/expressions'
import { isVisible } from '@/lib/flow/interview'
import type { AnswerValue, InterviewField, InterviewStep, InterviewValues } from '@/types/flow'

interface Props {
  token: string
  title: string
  productName: string
  disclaimer: string
  steps: InterviewStep[]
  saved: InterviewValues
  /** The first step that still needs answers, or null when the documents are ready. */
  startAt: number | null
  documents: { id: string; name: string; kind: 'pdf' | 'docx' }[]
  hasInstructions: boolean
}

export function InterviewClient(props: Props) {
  const { token, title, disclaimer, steps } = props
  const [index, setIndex] = useState(props.startAt ?? steps.length)
  const [values, setValues] = useState(props.saved)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const step = steps[index]

  function goTo(next: number) {
    setIndex(next)
    setErrors({})
    setProblem('')
    top.current?.scrollIntoView({ block: 'start' })
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setProblem('')
    const visible = step.fields.filter(field => isVisible(field, values))
    const { ok, data } = await api<{ values: InterviewValues; errors?: Record<string, string> }>(`/api/order/${token}`, 'POST', {
      stepId: step.id,
      values: Object.fromEntries(visible.map(f => [f.key, values[f.key] ?? (f.type === 'checkbox' ? false : '')]))
    })
    if (ok) {
      setValues(data.values)
      goTo(index + 1)
    } else {
      setErrors(data.errors ?? {})
      setProblem(data.error ?? 'Something went wrong. Please try again.')
    }
    setBusy(false)
  }

  if (!step) {
    return (
      <FlowShell title={title} stage="Download" disclaimer={disclaimer}>
        <Ready {...props} values={values} onEdit={goTo} />
      </FlowShell>
    )
  }

  return (
    <FlowShell title={title} stage="Answer" disclaimer={disclaimer}>
      <div ref={top} className="scroll-mt-6" />
      <form onSubmit={save} noValidate className="space-y-8">
        <div className="space-y-3">
          <p className="text-sm font-medium text-slate-500">Part {index + 1} of {steps.length}</p>
          <h1 className="text-2xl font-semibold text-slate-900 sm:text-3xl">{step.title}</h1>
          {step.description && <p className="text-lg text-slate-600">{step.description}</p>}
        </div>
        <div className="space-y-6">
          {step.fields.filter(field => isVisible(field, values)).map(field => (
            <Field key={field.key} field={field} value={values[field.key]} error={errors[field.key]}
              onChange={value => setValues(current => ({ ...current, [field.key]: value }))} />
          ))}
        </div>
        {problem && <Notice tone="red">{problem}</Notice>}
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : index === steps.length - 1 ? 'Finish' : 'Save and continue'}</Button>
          {index > 0 && <Button look="quiet" disabled={busy} onClick={() => goTo(index - 1)}>Back</Button>}
        </div>
      </form>
    </FlowShell>
  )
}

function Field({ field, value, error, onChange }: {
  field: InterviewField
  value: AnswerValue | undefined
  error?: string
  onChange: (value: AnswerValue) => void
}) {
  const id = `answer-${field.key}`
  const text = value === undefined || typeof value === 'boolean' ? '' : String(value)
  const shared = {
    id, className: inputClass, value: text, 'aria-invalid': !!error,
    'aria-describedby': [field.help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value)
  }
  const message = error && <p id={`${id}-error`} className="text-sm text-red-700">{error}</p>

  if (field.type === 'checkbox') {
    return (
      <div className="space-y-2">
        <label className="flex cursor-pointer items-start gap-3 text-slate-900">
          <input type="checkbox" checked={value === true} onChange={event => onChange(event.target.checked)} className="mt-1 size-5 shrink-0 accent-blue-600" />
          {field.label}
        </label>
        {message}
      </div>
    )
  }
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block font-medium text-slate-900">
        {field.label}{!field.required && <span className="font-normal text-slate-500"> (optional)</span>}
      </label>
      {field.help && <p id={`${id}-help`} className="text-sm text-slate-600">{field.help}</p>}
      {field.type === 'textarea' ? <textarea rows={3} {...shared} />
        : field.type === 'select' ? (
          <select {...shared}>
            <option value="">Choose…</option>
            {field.options?.map(option => <option key={option}>{option}</option>)}
          </select>
        ) : <input type={field.type === 'number' ? 'text' : field.type} inputMode={field.type === 'number' ? 'decimal' : undefined} {...shared} />}
      {message}
    </div>
  )
}

function Ready({ token, productName, documents, hasInstructions, steps, values, onEdit }: Props & { values: InterviewValues; onEdit: (index: number) => void }) {
  const [copied, setCopied] = useState(false)
  const pdfs = documents.filter(document => document.kind === 'pdf').length
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-slate-900 sm:text-3xl">Your documents are ready</h1>
        <p className="text-lg leading-relaxed text-slate-600">
          The packet has {hasInstructions && 'the filing instructions'}{hasInstructions && pdfs > 0 && ' and '}{pdfs > 0 && 'every form'} in one file, ready to print.
        </p>
        <a href={`/api/order/${token}/packet`} className={buttonClass('primary')}>Download {productName.toLowerCase()}</a>
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">One by one</h2>
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {documents.map(document => (
            <li key={document.id} className="flex items-center justify-between gap-4 px-5 py-3">
              <span className="text-slate-800">{document.name}</span>
              <a href={`/api/order/${token}/document/${document.id}`} className={buttonClass('secondary', 'sm')}>
                {document.kind === 'pdf' ? 'PDF' : 'Word'}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">Your answers</h2>
        {steps.map((step, index) => (
          <div key={step.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between gap-4">
              <h3 className="font-medium text-slate-900">{step.title}</h3>
              <Button look="quiet" size="sm" onClick={() => onEdit(index)}>Edit</Button>
            </div>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[14rem_1fr]">
              {step.fields.filter(field => isVisible(field, values) && asText(values[field.key])).map(field => (
                <div key={field.key} className="contents">
                  <dt className="text-slate-500">{field.label}</dt>
                  <dd className="mb-2 whitespace-pre-line text-slate-900 sm:mb-0">{asText(values[field.key])}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </section>

      <Notice tone="amber">
        <p className="mb-2">Only this address opens your answers and documents. Save it if you want to come back, and do not share it.</p>
        <Button look="secondary" size="sm" onClick={async () => { await navigator.clipboard.writeText(window.location.href); setCopied(true) }}>
          {copied ? 'Copied' : 'Copy the address'}
        </Button>
      </Notice>
    </div>
  )
}
