import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb, schema } from '@/db'
import { firstIncompleteStep, validateStep } from '@/lib/flow/interview'
import { logEvent } from '@/lib/flow/intake'
import { findOrder, isUnlocked } from '@/lib/flow/orders'
import { fail, isForeignOrigin, readBody } from '@/lib/http'

const stepAnswers = z.object({
  stepId: z.string().max(64),
  values: z.record(z.string().max(64), z.union([z.string().max(5000), z.number(), z.boolean()]))
})

/** Saves one step of the interview. Only a paid (or free) order has an interview. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (isForeignOrigin(req)) return fail('Not allowed', 403)
  const found = await findOrder((await params).token)
  if (!found) return fail('Order not found', 404)
  const { order, form } = found
  if (!isUnlocked(order)) return fail('This order has not been paid yet.', 402)

  const body = await readBody(req, stepAnswers)
  const steps = form.schema.flow.interview
  const step = steps.find(s => s.id === body?.stepId)
  if (!body || !step) return fail('That request was not understood.', 400)

  const result = validateStep(step, body.values, order.values)
  if (!result.ok) return fail('Please check the marked answers.', 422, { errors: result.errors })

  const next = firstIncompleteStep(steps, result.values)
  const completedNow = next === null && !order.completedAt
  await getDb().update(schema.orders)
    .set({ values: result.values, ...(completedNow && { completedAt: new Date() }) })
    .where(eq(schema.orders.id, order.id))
  if (completedNow) await logEvent(form.id, order.intakeId, 'completed', order.product.name)
  return NextResponse.json({ values: result.values, complete: next === null })
}
