import { blob, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { FormSchema } from '@/types/form'
import type { GateAnswer, InterviewValues, Product, TemplateInfo } from '@/types/flow'

const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID())
const createdAt = () => integer('created_at', { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date())
const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date())

export const users = sqliteTable('users', {
  id: id(),
  email: text('email').notNull().unique(),
  /** Empty until the owner of a prepared account chooses a password. */
  passwordHash: text('password_hash'),
  setupTokenHash: text('setup_token_hash'),
  setupExpiresAt: integer('setup_expires_at', { mode: 'timestamp_ms' }),
  /** Encrypted with ENCRYPTION_KEY, never sent back to the browser. */
  stripeSecretKey: text('stripe_secret_key'),
  stripeWebhookSecret: text('stripe_webhook_secret'),
  createdAt: createdAt(),
  updatedAt: updatedAt()
})

export const forms = sqliteTable('forms', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  schema: text('schema', { mode: 'json' }).$type<FormSchema>().notNull(),
  published: integer('published', { mode: 'boolean' }).notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, table => [index('forms_user_idx').on(table.userId)])

export const submissions = sqliteTable('submissions', {
  id: id(),
  formId: text('form_id').notNull().references(() => forms.id, { onDelete: 'cascade' }),
  data: text('data', { mode: 'json' }).$type<Record<string, string | boolean>>().notNull(),
  createdAt: createdAt()
}, table => [index('submissions_form_idx').on(table.formId)])

/** A PDF or Word template that belongs to a form. */
export const templates = sqliteTable('templates', {
  id: id(),
  formId: text('form_id').notNull().references(() => forms.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  kind: text('kind', { enum: ['pdf', 'docx'] }).notNull(),
  file: blob('file', { mode: 'buffer' }).notNull(),
  fields: text('fields', { mode: 'json' }).$type<TemplateInfo['fields']>().notNull(),
  mapping: text('mapping', { mode: 'json' }).$type<Record<string, string>>().notNull(),
  createdAt: createdAt()
}, table => [index('templates_form_idx').on(table.formId)])

/** One visitor's run through the gate. There is no "passed" column on purpose: see lib/flow/gate.ts. */
export const intakes = sqliteTable('intakes', {
  id: id(),
  formId: text('form_id').notNull().references(() => forms.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  answers: text('answers', { mode: 'json' }).$type<GateAnswer[]>().notNull(),
  /** Set the moment a red answer is given. A stopped intake can never be changed or continued. */
  blockedAt: integer('blocked_at', { mode: 'timestamp_ms' }),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, table => [index('intakes_form_idx').on(table.formId)])

export const intakeEvents = sqliteTable('intake_events', {
  id: id(),
  intakeId: text('intake_id').references(() => intakes.id, { onDelete: 'cascade' }),
  formId: text('form_id').notNull().references(() => forms.id, { onDelete: 'cascade' }),
  type: text('type', { enum: ['started', 'cautioned', 'acknowledged', 'blocked', 'passed', 'checkout_refused', 'ordered', 'paid', 'completed'] }).notNull(),
  detail: text('detail').notNull().default(''),
  createdAt: createdAt()
}, table => [index('events_form_idx').on(table.formId, table.createdAt)])

export const orders = sqliteTable('orders', {
  id: id(),
  formId: text('form_id').notNull().references(() => forms.id, { onDelete: 'cascade' }),
  intakeId: text('intake_id').notNull().references(() => intakes.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  email: text('email').notNull(),
  /** A copy taken at purchase, so later price changes never alter an order. */
  product: text('product', { mode: 'json' }).$type<Product>().notNull(),
  amount: integer('amount').notNull(),
  currency: text('currency').notNull(),
  status: text('status', { enum: ['pending', 'paid', 'free'] }).notNull(),
  stripeSessionId: text('stripe_session_id').unique(),
  paidAt: integer('paid_at', { mode: 'timestamp_ms' }),
  values: text('interview_values', { mode: 'json' }).$type<InterviewValues>().notNull(),
  completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, table => [index('orders_form_idx').on(table.formId)])

export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  resetsAt: integer('resets_at', { mode: 'timestamp_ms' }).notNull()
})
