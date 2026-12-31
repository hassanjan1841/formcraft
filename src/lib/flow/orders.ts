import { and, eq, inArray } from 'drizzle-orm'
import type Stripe from 'stripe'
import { getDb, schema } from '@/db'
import { hashToken, newToken } from '@/lib/crypto'
import { heavyWork } from '@/lib/env'
import { ownerStripe } from '@/lib/stripe'
import type { Product } from '@/types/flow'
import { firstIncompleteStep } from './interview'
import { logEvent, type GuidedForm, type Intake } from './intake'

export type Order = typeof schema.orders.$inferSelect

export async function createOrder(form: GuidedForm, intake: Intake, product: Product, email: string) {
  const token = newToken()
  const [order] = await getDb().insert(schema.orders).values({
    formId: form.id, intakeId: intake.id, tokenHash: await hashToken(token), email, product,
    amount: product.price, currency: form.schema.flow.currency,
    status: product.price === 0 ? 'free' : 'pending', values: {}
  }).returning()
  await logEvent(form.id, intake.id, 'ordered', product.name)
  return { order, token }
}

export async function findOrder(token: string) {
  if (!/^[\w-]{43}$/.test(token)) return null
  const db = getDb()
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.tokenHash, await hashToken(token)) })
  if (!order) return null
  const form = await db.query.forms.findFirst({ where: eq(schema.forms.id, order.formId) })
  return form?.schema.flow ? { order, form: form as GuidedForm } : null
}

/** Marks an order paid only when Stripe's own record says so, for this order, amount and currency. */
export async function settle(order: Order, session: Stripe.Checkout.Session): Promise<boolean> {
  const matches = session.payment_status === 'paid'
    && session.client_reference_id === order.id
    && session.id === order.stripeSessionId
    && session.amount_total === order.amount
    && session.currency === order.currency
  if (!matches) return false
  const { orders } = schema
  const changed = await getDb().update(orders).set({ status: 'paid', paidAt: new Date() })
    .where(and(eq(orders.id, order.id), eq(orders.status, 'pending'))).returning({ id: orders.id })
  if (changed.length > 0) await logEvent(order.formId, order.intakeId, 'paid', order.product.name)
  return true
}

/** Asks Stripe about a pending order, so a late or missing webhook never leaves a buyer waiting. */
export async function refreshPayment(order: Order, ownerId: string): Promise<boolean> {
  if (order.status !== 'pending') return true
  if (!order.stripeSessionId) return false
  const stripe = await ownerStripe(ownerId)
  if (!stripe) return false
  return settle(order, await stripe.client.checkout.sessions.retrieve(order.stripeSessionId))
}

export async function orderTemplates(order: Order) {
  const ids = order.product.documentIds ?? []
  if (ids.length === 0) return []
  const { templates } = schema
  const rows = await getDb().query.templates.findMany({
    where: and(eq(templates.formId, order.formId), inArray(templates.id, ids))
  })
  return ids.flatMap(id => rows.filter(row => row.id === id))
}

export function isUnlocked(order: Order): boolean {
  return order.status !== 'pending'
}

export function isComplete(form: GuidedForm, order: Order): boolean {
  return firstIncompleteStep(form.schema.flow.interview, order.values) === null
}

export async function buildDocument(order: Order, template: Awaited<ReturnType<typeof orderTemplates>>[number]) {
  return heavyWork(order.id).fill(template.kind, new Uint8Array(template.file), template.mapping, order.values)
}

export async function buildOrderPacket(form: GuidedForm, order: Order) {
  const templates = await orderTemplates(order)
  return heavyWork(order.id).packet({
    title: order.product.name,
    instructions: form.schema.flow.instructions,
    disclaimer: form.schema.flow.disclaimer,
    values: order.values,
    pdfs: templates.filter(t => t.kind === 'pdf').map(t => ({ name: t.name, bytes: new Uint8Array(t.file), mapping: t.mapping }))
  })
}
