import { and, count, desc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb, schema } from '@/db'
import { currentUserId } from '@/lib/auth'
import { fail } from '@/lib/http'

/** What happened on a guided intake: totals, orders and the latest events. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  const { id } = await params
  const { forms, intakeEvents, orders } = schema
  const db = getDb()
  const form = await db.query.forms.findFirst({ where: and(eq(forms.id, id), eq(forms.userId, userId)), columns: { id: true } })
  if (!form) return fail('Not found', 404)
  const [totals, orderRows, events] = await Promise.all([
    db.select({ type: intakeEvents.type, total: count() }).from(intakeEvents).where(eq(intakeEvents.formId, id)).groupBy(intakeEvents.type),
    db.select({
      id: orders.id, email: orders.email, product: orders.product, amount: orders.amount, currency: orders.currency,
      status: orders.status, completedAt: orders.completedAt, createdAt: orders.createdAt
    }).from(orders).where(eq(orders.formId, id)).orderBy(desc(orders.createdAt)).limit(200),
    db.query.intakeEvents.findMany({ where: eq(intakeEvents.formId, id), orderBy: desc(intakeEvents.createdAt), limit: 100 })
  ])
  return NextResponse.json({
    totals: Object.fromEntries(totals.map(row => [row.type, row.total])),
    orders: orderRows.map(({ product, ...order }) => ({ ...order, product: product.name })),
    events
  })
}
