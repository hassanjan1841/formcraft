'use client'
import { useRef, useState } from 'react'
import { useConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Button, Notice, smallInputClass } from '@/components/ui/controls'
import { api } from '@/lib/api'
import type { Flow, TemplateInfo } from '@/types/flow'
import { Panel, TextInput } from './parts'

interface Props {
  formId: string
  flow: Flow
  documents: TemplateInfo[]
  onChange: (documents: TemplateInfo[]) => void
}

export function DocumentsEditor({ formId, flow, documents, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const { confirm } = useConfirmDialog()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const keys = flow.interview.flatMap(step => step.fields.map(field => field.key))

  async function upload(file: File) {
    setBusy(true)
    setError('')
    const form = new FormData()
    form.set('file', file)
    const { ok, data } = await api<TemplateInfo>(`/api/forms/${formId}/templates`, 'POST', form)
    if (ok) onChange([...documents, data])
    else setError(data.error ?? 'The upload failed.')
    setBusy(false)
  }

  async function remove(document: TemplateInfo) {
    if (!(await confirm({ title: 'Delete document', message: `Delete "${document.name}"? Buyers who already ordered it can no longer download it.` }))) return
    const { ok, data } = await api(`/api/forms/${formId}/templates/${document.id}`, 'DELETE')
    if (ok) onChange(documents.filter(d => d.id !== document.id))
    else setError(data.error ?? 'The document was not deleted.')
  }

  return (
    <div className="space-y-5">
      <Panel title="Document templates" hint="A PDF with fillable fields, or a Word file with placeholders such as {client_name}. Up to 1.5 MB."
        action={<Button size="sm" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Reading the file…' : 'Upload a template'}</Button>}>
        <input ref={input} type="file" hidden accept=".pdf,.docx" onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) upload(file)
        }} />
        {error && <Notice tone="red">{error}</Notice>}
        {documents.length === 0 && <p className="text-sm text-slate-600">No documents yet.</p>}
      </Panel>
      <datalist id="answer-keys">{keys.map(key => <option key={key} value={`{${key}}`} />)}</datalist>
      {documents.map(document => (
        <Panel key={document.id} title={document.name || 'Untitled document'}
          hint={document.kind === 'pdf' ? `PDF, ${document.fields.length} fields. Say what goes in each one.` : `Word, ${document.fields.length} placeholders. Each one fills in the answer with the same key.`}
          action={<Button look="danger" size="sm" onClick={() => remove(document)}>Delete</Button>}>
          <TextInput label="Name the buyer sees" value={document.name} className="max-w-md"
            onChange={name => onChange(documents.map(d => (d.id === document.id ? { ...d, name } : d)))} />
          {document.kind === 'docx' ? (
            <p className="flex flex-wrap gap-2">
              {document.fields.map(field => <code key={field.name} className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">{`{${field.name}}`}</code>)}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-slate-500"><tr><th className="py-2 pr-4 font-medium">Field in the PDF</th><th className="py-2 font-medium">Filled with</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {document.fields.map(field => (
                    <tr key={field.name}>
                      <td className="py-2 pr-4 text-slate-800">{field.name}{field.type !== 'text' && <span className="text-slate-500"> ({field.type})</span>}</td>
                      <td className="py-1.5">
                        <input aria-label={`Filled with, for ${field.name}`} list="answer-keys" value={document.mapping[field.name] ?? ''} placeholder="Leave empty"
                          className={`${smallInputClass} min-w-56 font-mono text-xs`}
                          onChange={event => onChange(documents.map(d => d.id === document.id ? { ...d, mapping: { ...d.mapping, [field.name]: event.target.value } } : d))} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ))}
      <p className="text-sm text-slate-600">
        Dates: <code>{'{filed_on|long}'}</code> writes June 3, 2026 and <code>{'{filed_on|+30}'}</code> the date 30 days later.
        Tick boxes: <code>{'{abroad=Yes}'}</code>. Two versions: <code>{'{abroad=Yes?60:30}'}</code>.
      </p>
    </div>
  )
}
