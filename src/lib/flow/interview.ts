import type { InterviewField, InterviewStep, InterviewValues } from '@/types/flow'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_TEXT = 4000

export function isVisible(field: InterviewField, values: InterviewValues): boolean {
  if (!field.showIf) return true
  const current = values[field.showIf.key]
  const asText = typeof current === 'boolean' ? (current ? 'Yes' : 'No') : String(current ?? '')
  return asText === field.showIf.equals
}

function isRealDate(value: string): boolean {
  if (!DATE.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

function checkField(field: InterviewField, raw: unknown): { value?: InterviewValues[string]; error?: string } {
  if (field.type === 'checkbox') {
    const checked = raw === true
    return field.required && !checked ? { error: 'Please tick this box to continue.' } : { value: checked }
  }
  const text = (typeof raw === 'string' || typeof raw === 'number' ? String(raw) : '').trim()
  if (!text) return field.required ? { error: 'Please fill this in.' } : { value: '' }
  if (text.length > MAX_TEXT) return { error: 'This is too long.' }
  if (field.type === 'email' && !EMAIL.test(text)) return { error: 'Please enter a valid email address.' }
  if (field.type === 'date' && !isRealDate(text)) return { error: 'Please enter a valid date.' }
  if (field.type === 'number' && !Number.isFinite(Number(text))) return { error: 'Please enter a number.' }
  if (field.type === 'select' && !field.options?.includes(text)) return { error: 'Please pick one of the choices.' }
  return { value: text }
}

/** Validates one step. Hidden fields are dropped, so stale answers never reach a document. */
export function validateStep(step: InterviewStep, input: Record<string, unknown>, saved: InterviewValues) {
  const values: InterviewValues = { ...saved }
  const errors: Record<string, string> = {}
  for (const field of step.fields) {
    if (!isVisible(field, values)) {
      delete values[field.key]
      continue
    }
    const { value, error } = checkField(field, input[field.key])
    if (error) errors[field.key] = error
    else if (value !== undefined) values[field.key] = value
  }
  return { values, errors, ok: Object.keys(errors).length === 0 }
}

/** The first step that still has a problem, or null when every answer is in place. */
export function firstIncompleteStep(steps: InterviewStep[], values: InterviewValues): number | null {
  const index = steps.findIndex(step => !validateStep(step, values, values).ok)
  return index === -1 ? null : index
}
