import { z } from 'zod'
import type { Flow } from '@/types/flow'

const text = (max: number) => z.string().max(max)
const id = z.string().min(1).max(64)
const key = z.string().regex(/^[a-z][a-z0-9_]{0,48}$/, 'Use small letters, numbers and _ only.')
const link = z.string().max(500).refine(value => value === '' || /^https:\/\/[^\s]+$/.test(value), 'Links must start with https://')

const rule = {
  outcome: z.enum(['green', 'yellow', 'red']),
  message: text(1500).optional(),
  next: text(64).optional()
}

const question = z.discriminatedUnion('type', [
  z.object({
    id, type: z.literal('choice'), label: text(400), help: text(1000).optional(),
    options: z.array(z.object({ id, label: text(300), ...rule })).max(20)
  }),
  z.object({
    id, type: z.literal('number'), label: text(400), help: text(1000).optional(), unit: text(30).optional(),
    min: z.number().finite().optional(), max: z.number().finite().optional(),
    rules: z.array(z.object({ id, operator: z.enum(['lt', 'lte', 'gt', 'gte', 'eq']), value: z.number().finite(), ...rule })).max(20)
  })
])

export const flowSchema: z.ZodType<Flow> = z.object({
  gate: z.object({
    heading: text(200), intro: text(2000), startLabel: text(60),
    bookingUrl: link.optional(), bookingLabel: text(80).optional(),
    acknowledgment: text(600), redHeading: text(200), yellowHeading: text(200),
    allowRestart: z.boolean(),
    questions: z.array(question).max(60)
  }),
  currency: z.string().regex(/^[a-z]{3}$/),
  products: z.array(z.object({
    id, kind: z.enum(['documents', 'service']), name: text(120), description: text(1000),
    price: z.number().int().min(0).max(99_999_999),
    documentIds: z.array(id).max(20).optional(), bookingUrl: link.optional()
  })).max(20),
  interview: z.array(z.object({
    id, title: text(200), description: text(1000).optional(),
    fields: z.array(z.object({
      id, key, type: z.enum(['text', 'textarea', 'email', 'date', 'number', 'select', 'checkbox']),
      label: text(300), help: text(600).optional(), required: z.boolean(),
      options: z.array(text(200)).max(100).optional(),
      showIf: z.object({ key, equals: text(200) }).optional()
    })).max(60)
  })).max(30),
  instructions: text(8000),
  disclaimer: text(2000)
})
