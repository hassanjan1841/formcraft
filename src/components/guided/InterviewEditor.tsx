'use client'
import { Button, smallInputClass } from '@/components/ui/controls'
import type { Flow, InterviewField, InterviewFieldType, InterviewStep } from '@/types/flow'
import { Labeled, moveTo, newId, Panel, removeAt, replaceAt, RowTools, TextArea, TextInput, Toggle } from './parts'

const types: { value: InterviewFieldType; label: string }[] = [
  { value: 'text', label: 'Short text' }, { value: 'textarea', label: 'Long text' }, { value: 'email', label: 'Email' },
  { value: 'date', label: 'Date' }, { value: 'number', label: 'Number' }, { value: 'select', label: 'Choice' }, { value: 'checkbox', label: 'Tick box' }
]

const toKey = (text: string) => text.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^[^a-z]+/, '').slice(0, 49)

export function InterviewEditor({ flow, onChange }: { flow: Flow; onChange: (flow: Flow) => void }) {
  const steps = flow.interview
  const set = (interview: InterviewStep[]) => onChange({ ...flow, interview })
  const allFields = steps.flatMap(step => step.fields)
  const newField = (): InterviewField => {
    let number = allFields.length + 1
    while (allFields.some(field => field.key === `answer_${number}`)) number++
    return { id: newId(), key: `answer_${number}`, type: 'text', label: '', required: true }
  }

  return (
    <div className="space-y-5">
      {steps.map((step, index) => (
        <Panel key={step.id} title={`Part ${index + 1}`}
          action={<RowTools name={`part ${index + 1}`} index={index} count={steps.length} onMove={to => set(moveTo(steps, index, to))} onRemove={() => set(removeAt(steps, index))} />}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Title" value={step.title} onChange={title => set(replaceAt(steps, index, { ...step, title }))} />
            <TextInput label="Description (optional)" value={step.description ?? ''} onChange={description => set(replaceAt(steps, index, { ...step, description }))} />
          </div>
          <ul className="space-y-3">
            {step.fields.map((field, i) => (
              <li key={field.id}>
                <FieldEditor field={field} index={i} count={step.fields.length}
                  earlier={allFields.slice(0, allFields.indexOf(field)).filter(f => f.type === 'select' || f.type === 'checkbox')}
                  onChange={next => set(replaceAt(steps, index, { ...step, fields: replaceAt(step.fields, i, next) }))}
                  onMove={to => set(replaceAt(steps, index, { ...step, fields: moveTo(step.fields, i, to) }))}
                  onRemove={() => set(replaceAt(steps, index, { ...step, fields: removeAt(step.fields, i) }))} />
              </li>
            ))}
          </ul>
          <Button look="secondary" size="sm" onClick={() => set(replaceAt(steps, index, { ...step, fields: [...step.fields, newField()] }))}>Add a question</Button>
        </Panel>
      ))}
      <Button look="secondary" onClick={() => set([...steps, { id: newId(), title: `Part ${steps.length + 1}`, fields: [newField()] }])}>Add a part</Button>

      <Panel title="Filing instructions" hint="The first pages of the packet. One step per line. A line that starts with # is a heading. Answers work here too, such as {case_number}.">
        <TextArea label="Instructions" rows={10} value={flow.instructions} onChange={instructions => onChange({ ...flow, instructions })} />
        <TextArea label="Disclaimer, shown on every page" value={flow.disclaimer} onChange={disclaimer => onChange({ ...flow, disclaimer })} />
      </Panel>
    </div>
  )
}

function FieldEditor({ field, index, count, earlier, onChange, onMove, onRemove }: {
  field: InterviewField
  index: number
  count: number
  earlier: InterviewField[]
  onChange: (field: InterviewField) => void
  onMove: (to: number) => void
  onRemove: () => void
}) {
  const source = earlier.find(f => f.key === field.showIf?.key)
  const choices = source?.type === 'checkbox' ? ['Yes', 'No'] : source?.options ?? []
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-4">
      <div className="flex items-center justify-between gap-3">
        <code className="truncate text-sm text-slate-600">{`{${field.key}}`}</code>
        <RowTools name={field.label || 'question'} index={index} count={count} onMove={onMove} onRemove={onRemove} />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem_9rem]">
        <TextInput label="Question" value={field.label} onChange={label => onChange({ ...field, label })} />
        <TextInput label="Key for documents" value={field.key} onChange={key => onChange({ ...field, key: toKey(key) })} />
        <Labeled label="Type">
          <select value={field.type} className={smallInputClass} onChange={event => onChange({ ...field, type: event.target.value as InterviewFieldType })}>
            {types.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
          </select>
        </Labeled>
      </div>
      <TextInput label="Help text (optional)" value={field.help ?? ''} onChange={help => onChange({ ...field, help })} />
      {field.type === 'select' && (
        <TextArea label="Choices, one per line" rows={Math.min(8, Math.max(3, field.options?.length ?? 0))} value={(field.options ?? []).join('\n')}
          onChange={text => onChange({ ...field, options: text.split('\n') })} />
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Toggle label="Required" checked={field.required} onChange={required => onChange({ ...field, required })} />
        {earlier.length > 0 && (
          <label className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            Show
            <select value={field.showIf?.key ?? ''} className={`${smallInputClass} w-auto max-w-56`}
              onChange={event => onChange({ ...field, showIf: event.target.value ? { key: event.target.value, equals: '' } : undefined })}>
              <option value="">always</option>
              {earlier.map(f => <option key={f.key} value={f.key}>only if “{f.label}” is</option>)}
            </select>
            {field.showIf && (
              <select aria-label="Answer" value={field.showIf.equals} className={`${smallInputClass} w-auto max-w-56`}
                onChange={event => onChange({ ...field, showIf: { key: field.showIf!.key, equals: event.target.value } })}>
                <option value="">choose…</option>
                {choices.map(choice => <option key={choice}>{choice}</option>)}
              </select>
            )}
          </label>
        )}
      </div>
    </div>
  )
}
