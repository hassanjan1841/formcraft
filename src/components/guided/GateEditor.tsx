'use client'
import { Button, smallInputClass } from '@/components/ui/controls'
import type { AnswerRule, GateQuestion, GateSettings, NumberOperator, Outcome } from '@/types/flow'
import { Labeled, moveTo, newId, Panel, removeAt, replaceAt, RowTools, TextArea, TextInput, Toggle } from './parts'

const outcomes: { value: Outcome; label: string; tone: string }[] = [
  { value: 'green', label: 'Green: continue', tone: 'border-l-emerald-500' },
  { value: 'yellow', label: 'Yellow: warn first', tone: 'border-l-amber-500' },
  { value: 'red', label: 'Red: stop here', tone: 'border-l-red-600' }
]

const operators: { value: NumberOperator; label: string }[] = [
  { value: 'lt', label: 'less than' }, { value: 'lte', label: 'at most' }, { value: 'eq', label: 'exactly' },
  { value: 'gte', label: 'at least' }, { value: 'gt', label: 'more than' }
]

interface Props { gate: GateSettings; onChange: (gate: GateSettings) => void }

export function GateEditor({ gate, onChange }: Props) {
  const set = (changes: Partial<GateSettings>) => onChange({ ...gate, ...changes })
  const { questions } = gate
  const add = (type: GateQuestion['type']) => set({
    questions: [...questions, type === 'choice'
      ? { id: newId(), type, label: '', options: [{ id: newId(), label: 'Yes', outcome: 'green' }, { id: newId(), label: 'No', outcome: 'green' }] }
      : { id: newId(), type, label: '', min: 0, rules: [] }]
  })

  return (
    <div className="space-y-5">
      <Panel title="Questions" hint="Asked one at a time, from the top. The visitor never sees which answers stop them.">
        {questions.length === 0 && <p className="text-sm text-slate-600">No questions yet. Add the first one below.</p>}
        <ol className="space-y-4">
          {questions.map((question, index) => (
            <li key={question.id}>
              <QuestionEditor question={question} index={index} questions={questions}
                onChange={next => set({ questions: replaceAt(questions, index, next) })}
                onMove={to => set({ questions: moveTo(questions, index, to) })}
                onRemove={() => set({ questions: removeAt(questions, index) })} />
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button look="secondary" size="sm" onClick={() => add('choice')}>Add a choice question</Button>
          <Button look="secondary" size="sm" onClick={() => add('number')}>Add a number question</Button>
        </div>
      </Panel>

      <Panel title="First screen">
        <TextInput label="Heading" value={gate.heading} onChange={heading => set({ heading })} />
        <TextArea label="Introduction" value={gate.intro} onChange={intro => set({ intro })} />
        <TextInput label="Start button" value={gate.startLabel} onChange={startLabel => set({ startLabel })} className="max-w-xs" />
      </Panel>

      <Panel title="Yellow and red screens" hint="Each answer has its own message above. These parts are shared.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Yellow heading" value={gate.yellowHeading} onChange={yellowHeading => set({ yellowHeading })} />
          <TextInput label="Red heading" value={gate.redHeading} onChange={redHeading => set({ redHeading })} />
          <TextInput label="Booking link" placeholder="https://" value={gate.bookingUrl ?? ''} onChange={bookingUrl => set({ bookingUrl })} />
          <TextInput label="Booking button" value={gate.bookingLabel ?? ''} onChange={bookingLabel => set({ bookingLabel })} />
        </div>
        <TextArea label="Acknowledgment the visitor ticks on yellow" rows={2} value={gate.acknowledgment} onChange={acknowledgment => set({ acknowledgment })} />
        <Toggle label="Let a stopped visitor check a different case. It starts from question one, and the stopped check stays stopped."
          checked={gate.allowRestart} onChange={allowRestart => set({ allowRestart })} />
      </Panel>
    </div>
  )
}

function QuestionEditor({ question, index, questions, onChange, onMove, onRemove }: {
  question: GateQuestion
  index: number
  questions: GateQuestion[]
  onChange: (question: GateQuestion) => void
  onMove: (to: number) => void
  onRemove: () => void
}) {
  const later = questions.slice(index + 1).map((q, offset) => ({ id: q.id, label: `Question ${index + offset + 2}: ${q.label || 'no text yet'}` }))
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-slate-900">Question {index + 1}</span>
        <RowTools name={`question ${index + 1}`} index={index} count={questions.length} onMove={onMove} onRemove={onRemove} />
      </div>
      <TextInput label="Question" value={question.label} onChange={label => onChange({ ...question, label })} />
      <TextInput label="Help text (optional)" value={question.help ?? ''} onChange={help => onChange({ ...question, help })} />

      {question.type === 'choice' ? (
        <>
          <ul className="space-y-3">
            {question.options.map((option, i) => (
              <RuleBox key={option.id} rule={option} later={later}
                onChange={changes => onChange({ ...question, options: replaceAt(question.options, i, { ...option, ...changes }) })}
                onRemove={() => onChange({ ...question, options: removeAt(question.options, i) })}>
                <input aria-label={`Answer ${i + 1}`} value={option.label} placeholder="Answer" className={smallInputClass}
                  onChange={event => onChange({ ...question, options: replaceAt(question.options, i, { ...option, label: event.target.value }) })} />
              </RuleBox>
            ))}
          </ul>
          <Button look="quiet" size="sm" onClick={() => onChange({ ...question, options: [...question.options, { id: newId(), label: '', outcome: 'green' }] })}>Add an answer</Button>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <TextInput label="Unit" value={question.unit ?? ''} placeholder="days" onChange={unit => onChange({ ...question, unit })} />
            <NumberInput label="Lowest" value={question.min} onChange={min => onChange({ ...question, min })} />
            <NumberInput label="Highest" value={question.max} onChange={max => onChange({ ...question, max })} />
          </div>
          <p className="text-sm text-slate-600">The first rule that fits is used. A number that fits none is green.</p>
          <ul className="space-y-3">
            {question.rules.map((rule, i) => (
              <RuleBox key={rule.id} rule={rule} later={later}
                onChange={changes => onChange({ ...question, rules: replaceAt(question.rules, i, { ...rule, ...changes }) })}
                onRemove={() => onChange({ ...question, rules: removeAt(question.rules, i) })}>
                <div className="flex gap-2">
                  <select aria-label="Comparison" value={rule.operator} className={smallInputClass}
                    onChange={event => onChange({ ...question, rules: replaceAt(question.rules, i, { ...rule, operator: event.target.value as NumberOperator }) })}>
                    {operators.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <input aria-label="Number" type="number" value={rule.value} className={`${smallInputClass} max-w-28`}
                    onChange={event => onChange({ ...question, rules: replaceAt(question.rules, i, { ...rule, value: Number(event.target.value) }) })} />
                </div>
              </RuleBox>
            ))}
          </ul>
          <Button look="quiet" size="sm" onClick={() => onChange({ ...question, rules: [...question.rules, { id: newId(), operator: 'gt', value: 0, outcome: 'yellow' }] })}>Add a rule</Button>
        </>
      )}
    </div>
  )
}

function NumberInput({ label, value, onChange }: { label: string; value?: number; onChange: (value?: number) => void }) {
  return (
    <Labeled label={label}>
      <input type="number" value={value ?? ''} className={smallInputClass}
        onChange={event => onChange(event.target.value === '' ? undefined : Number(event.target.value))} />
    </Labeled>
  )
}

function RuleBox({ rule, later, children, onChange, onRemove }: {
  rule: AnswerRule
  later: { id: string; label: string }[]
  children: React.ReactNode
  onChange: (changes: Partial<AnswerRule>) => void
  onRemove: () => void
}) {
  const tone = outcomes.find(o => o.value === rule.outcome)?.tone
  return (
    <li className={`space-y-2 rounded-lg border border-l-4 border-slate-200 bg-slate-50 p-3 ${tone}`}>
      <div className="grid gap-2 sm:grid-cols-[1fr_11rem_auto]">
        {children}
        <select aria-label="What happens" value={rule.outcome} className={smallInputClass} onChange={event => onChange({ outcome: event.target.value as Outcome })}>
          {outcomes.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Button look="danger" size="sm" onClick={onRemove}>Remove</Button>
      </div>
      {rule.outcome !== 'green' && (
        <textarea aria-label="Message" rows={2} value={rule.message ?? ''} className={smallInputClass}
          placeholder={rule.outcome === 'red' ? 'Tell them why they cannot continue and what to do instead' : 'What should they know before they continue?'}
          onChange={event => onChange({ message: event.target.value })} />
      )}
      {rule.outcome !== 'red' && (
        <label className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          Then go to
          <select value={rule.next ?? ''} className={`${smallInputClass} w-auto max-w-full flex-1`} onChange={event => onChange({ next: event.target.value || undefined })}>
            <option value="">the next question</option>
            {later.map(q => <option key={q.id} value={q.id}>{q.label}</option>)}
            <option value="pass">checkout, no more questions</option>
          </select>
        </label>
      )}
    </li>
  )
}
