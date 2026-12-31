import { z } from 'zod'
import type { FormField } from '@/types/form'

export const simpleFields = z.array(z.object({
  id: z.string().min(1).max(64),
  type: z.enum(['text', 'email', 'textarea', 'select', 'radio', 'checkbox', 'date', 'number', 'file']),
  label: z.string().max(300),
  required: z.boolean(),
  placeholder: z.string().max(200).optional(),
  options: z.array(z.string().max(200)).max(100).optional()
})).max(200)

/** The rule for one answer, shared by the browser and the server. Returns the problem, or null. */
export function fieldProblem(field: FormField, value: string | boolean | undefined): string | null {
  const empty = typeof value === 'boolean' ? !value : !value?.trim()
  if (empty) return field.required ? 'This field is required' : null
  if (typeof value !== 'string') return field.type === 'checkbox' ? null : 'Please check this answer'
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Please enter a valid email address'
  if (field.type === 'number' && !Number.isFinite(Number(value))) return 'Please enter a number'
  if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Please enter a valid date'
  if ((field.type === 'select' || field.type === 'radio') && !field.options?.includes(value)) return 'Please pick one of the choices'
  if (value.length > 5000) return 'This is too long'
  return null
}
