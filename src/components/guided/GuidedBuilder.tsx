'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button, buttonClass, Notice } from '@/components/ui/controls'
import { api } from '@/lib/api'
import toast from '@/lib/toast'
import type { Flow, TemplateInfo } from '@/types/flow'
import { Activity } from './Activity'
import { CheckoutEditor } from './CheckoutEditor'
import { DocumentsEditor } from './DocumentsEditor'
import { GateEditor } from './GateEditor'
import { InterviewEditor } from './InterviewEditor'

const tabs = ['Questions', 'Checkout', 'Interview', 'Documents', 'Activity'] as const

interface Props { formId: string; title: string; published: boolean; flow: Flow; documents: TemplateInfo[] }

/** Empty lines are kept while typing and dropped on save, so a choice list never holds a blank one. */
function tidy(flow: Flow): Flow {
  return {
    ...flow,
    interview: flow.interview.map(step => ({
      ...step, fields: step.fields.map(field => ({ ...field, options: field.type === 'select' ? field.options?.map(o => o.trim()).filter(Boolean) : undefined }))
    }))
  }
}

export function GuidedBuilder(props: Props) {
  const { formId } = props
  const [title, setTitle] = useState(props.title)
  const [flow, setFlow] = useState(props.flow)
  const [documents, setDocuments] = useState(props.documents)
  const [published, setPublished] = useState(props.published)
  const [tab, setTab] = useState<(typeof tabs)[number]>('Questions')
  const [saving, setSaving] = useState(false)
  const [changed, setChanged] = useState(false)
  const [problems, setProblems] = useState<string[]>([])

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  const edit = <T,>(setter: (value: T) => void) => (value: T) => { setter(value); setChanged(true) }

  async function save(publish: boolean) {
    setSaving(true)
    setProblems([])
    const saved = await Promise.all(documents.map(({ id, name, mapping }) => api(`/api/forms/${formId}/templates/${id}`, 'PUT', { name, mapping })))
    const failed = saved.find(result => !result.ok)
    const { ok, data } = failed ?? await api(`/api/forms/${formId}`, 'PUT', { title, schema: { fields: [], flow: tidy(flow) }, published: publish })
    if (ok) {
      setPublished(publish)
      setChanged(false)
      toast.success(publish ? 'Saved and live' : published ? 'Taken offline' : 'Draft saved')
    } else {
      setProblems(data.problems ?? [data.error ?? 'Your changes were not saved.'])
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    setSaving(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <Link href="/dashboard" className="text-sm text-slate-600 hover:text-slate-900">Your forms</Link>
          <div className="flex items-center gap-3">
            <input aria-label="Title" value={title} onChange={event => edit(setTitle)(event.target.value)}
              className="w-full min-w-0 border-b border-transparent bg-transparent py-1 text-2xl font-semibold text-slate-900 hover:border-slate-300 focus:border-blue-600 focus:outline-none" />
            <span className={`shrink-0 rounded-md px-2 py-1 text-sm font-medium ${published ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700'}`}>{published ? 'Live' : 'Draft'}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {published && <a href={`/f/${formId}`} target="_blank" rel="noreferrer" className={buttonClass('quiet', 'sm')}>Open</a>}
          {published
            ? <Button look="secondary" size="sm" disabled={saving} onClick={() => save(false)}>Take offline</Button>
            : <Button look="secondary" size="sm" disabled={saving} onClick={() => save(false)}>Save draft</Button>}
          <Button size="sm" disabled={saving} onClick={() => save(true)}>{saving ? 'Saving…' : published ? 'Save changes' : 'Publish'}</Button>
        </div>
      </div>

      {problems.length > 0 && (
        <Notice tone="red">
          <p className="font-medium">{problems.length === 1 ? 'One thing to fix' : `${problems.length} things to fix`}</p>
          <ul className="mt-1 list-disc pl-5">{problems.map(problem => <li key={problem}>{problem}</li>)}</ul>
        </Notice>
      )}

      <div role="tablist" aria-label="Parts of this intake" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map(name => (
          <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-blue-600 ${tab === name ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
            {name}
          </button>
        ))}
      </div>

      {tab === 'Questions' && <GateEditor gate={flow.gate} onChange={gate => edit(setFlow)({ ...flow, gate })} />}
      {tab === 'Checkout' && <CheckoutEditor flow={flow} documents={documents} onChange={edit(setFlow)} />}
      {tab === 'Interview' && <InterviewEditor flow={flow} onChange={edit(setFlow)} />}
      {tab === 'Documents' && <DocumentsEditor formId={formId} flow={flow} documents={documents} onChange={edit(setDocuments)} />}
      {tab === 'Activity' && <Activity formId={formId} />}
    </div>
  )
}
