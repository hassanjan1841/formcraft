'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, buttonClass, inputClass, Notice } from '@/components/ui/controls'
import { api } from '@/lib/api'
import type { IntakeView } from '@/lib/flow/intake'

interface Props {
  formId: string
  heading: string
  intro: string
  startLabel: string
  initial: IntakeView
}

type Action =
  | { action: 'start' | 'restart' | 'back' }
  | { action: 'answer'; questionId: string; value: string | number }
  | { action: 'acknowledge'; questionId: string }

export function GateClient({ formId, heading, intro, startLabel, initial }: Props) {
  const router = useRouter()
  const [view, setView] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)

  useEffect(() => {
    if (moved.current) headingRef.current?.focus()
  }, [view])

  async function send(action: Action) {
    setBusy(true)
    setError('')
    const { ok, data } = await api<IntakeView & { view?: IntakeView }>(`/api/intake/${formId}`, 'POST', action)
    const next = ok ? data : data.view
    if (!ok) setError(data.error ?? 'Something went wrong. Please try again.')
    if (next) {
      moved.current = true
      setView(next)
      if (next.step === 'passed') return router.push(`/f/${formId}/checkout`)
    }
    setBusy(false)
  }

  const title = (text: string) => (
    <h1 ref={headingRef} tabIndex={-1} className="text-balance text-2xl font-semibold leading-snug text-slate-900 outline-none sm:text-3xl">{text}</h1>
  )

  return (
    <div className="space-y-7">
      {error && <Notice tone="red">{error}</Notice>}

      {view.step === 'start' && (
        <>
          {title(heading)}
          <p className="whitespace-pre-line text-lg leading-relaxed text-slate-600">{intro}</p>
          <Button onClick={() => send({ action: 'start' })} disabled={busy}>{startLabel}</Button>
        </>
      )}

      {view.step === 'question' && (
        <QuestionForm key={view.question.id} question={view.question} number={view.number} canGoBack={view.canGoBack}
          busy={busy} title={title} onAnswer={value => send({ action: 'answer', questionId: view.question.id, value })}
          onBack={() => send({ action: 'back' })} />
      )}

      {view.step === 'caution' && (
        <Caution key={view.questionId} view={view} busy={busy} title={title}
          onContinue={() => send({ action: 'acknowledge', questionId: view.questionId })} onBack={() => send({ action: 'back' })} />
      )}

      {view.step === 'stopped' && (
        <section className="space-y-6 rounded-xl border border-red-200 bg-white p-6 sm:p-8">
          <p className="inline-flex rounded-md bg-red-50 px-2.5 py-1 text-sm font-medium text-red-800">This check has ended</p>
          {title(view.heading)}
          {view.message && <p className="whitespace-pre-line text-lg leading-relaxed text-slate-700">{view.message}</p>}
          <div className="flex flex-wrap gap-3">
            {view.booking && <BookingLink {...view.booking} />}
            {view.canRestart && (
              <Button look="secondary" disabled={busy} onClick={() => send({ action: 'restart' })}>Check a different case</Button>
            )}
          </div>
        </section>
      )}

      {view.step === 'passed' && <p className="text-lg text-slate-600">All set. Opening your options…</p>}
    </div>
  )
}

function BookingLink({ url, label }: { url: string; label: string }) {
  return <a href={url} target="_blank" rel="noreferrer" className={buttonClass('primary')}>{label}</a>
}

type Question = Extract<IntakeView, { step: 'question' }>['question']

function QuestionForm({ question, number, canGoBack, busy, title, onAnswer, onBack }: {
  question: Question
  number: number
  canGoBack: boolean
  busy: boolean
  title: (text: string) => React.ReactNode
  onAnswer: (value: string | number) => void
  onBack: () => void
}) {
  const [amount, setAmount] = useState('')
  return (
    <section className="space-y-6" aria-busy={busy}>
      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-500">Question {number}</p>
        {title(question.label)}
        {question.help && <p className="text-base leading-relaxed text-slate-600">{question.help}</p>}
      </div>

      {question.type === 'choice' ? (
        <ul className="space-y-3">
          {question.options.map(option => (
            <li key={option.id}>
              <button type="button" disabled={busy} onClick={() => onAnswer(option.id)}
                className="w-full rounded-xl border border-slate-300 bg-white px-5 py-4 text-left text-lg text-slate-900 transition-colors hover:border-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60">
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <form className="flex flex-wrap items-center gap-3" onSubmit={event => { event.preventDefault(); onAnswer(Number(amount)) }}>
          <label className="flex items-center gap-3 text-lg text-slate-700">
            <span className="sr-only">{question.label}</span>
            <input type="number" inputMode="decimal" required value={amount} min={question.min} max={question.max} step="any"
              onChange={event => setAmount(event.target.value)} className={`${inputClass} w-32 tabular-nums`} />
            {question.unit}
          </label>
          <Button type="submit" disabled={busy || amount === ''}>Continue</Button>
        </form>
      )}

      {canGoBack && <Button look="quiet" size="sm" disabled={busy} onClick={onBack}>Back</Button>}
    </section>
  )
}

function Caution({ view, busy, title, onContinue, onBack }: {
  view: Extract<IntakeView, { step: 'caution' }>
  busy: boolean
  title: (text: string) => React.ReactNode
  onContinue: () => void
  onBack: () => void
}) {
  const [accepted, setAccepted] = useState(false)
  return (
    <section className="space-y-6 rounded-xl border border-amber-300 bg-white p-6 sm:p-8">
      <p className="inline-flex rounded-md bg-amber-100 px-2.5 py-1 text-sm font-medium text-amber-900">Please read</p>
      {title(view.heading)}
      <p className="whitespace-pre-line text-lg leading-relaxed text-slate-700">{view.message}</p>
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 p-4 text-slate-800">
        <input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} className="mt-1 size-5 shrink-0 accent-blue-600" />
        {view.acknowledgment}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={!accepted || busy} onClick={onContinue}>Continue</Button>
        {view.booking && <a href={view.booking.url} target="_blank" rel="noreferrer" className={buttonClass('secondary')}>{view.booking.label}</a>}
        <Button look="quiet" disabled={busy} onClick={onBack}>Change my answer</Button>
      </div>
    </section>
  )
}
