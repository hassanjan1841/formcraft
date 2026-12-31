import { and, eq, isNull } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { getDb, schema } from '@/db'
import { hashToken, newToken } from '@/lib/crypto'
import type { Flow, GateAnswer, GateSettings } from '@/types/flow'
import { evaluateGate, publicQuestion, type GateState } from './gate'

type Form = typeof schema.forms.$inferSelect
export type Intake = typeof schema.intakes.$inferSelect
export type EventType = (typeof schema.intakeEvents.$inferInsert)['type']
export type GuidedForm = Form & { schema: { flow: Flow } }

const COOKIE_DAYS = 14
const cookieName = (formId: string) => `fc_intake_${formId}`

export async function loadGuidedForm(formId: string): Promise<GuidedForm | null> {
  const form = await getDb().query.forms.findFirst({ where: eq(schema.forms.id, formId) })
  return form?.published && form.schema.flow ? (form as GuidedForm) : null
}

export async function logEvent(formId: string, intakeId: string | null, type: EventType, detail = '') {
  await getDb().insert(schema.intakeEvents).values({ formId, intakeId, type, detail: detail.slice(0, 300) })
}

/** The visitor's intake, found only through the httpOnly cookie set when they started. */
export async function currentIntake(formId: string): Promise<Intake | null> {
  const token = (await cookies()).get(cookieName(formId))?.value
  if (!token) return null
  const intake = await getDb().query.intakes.findFirst({
    where: and(eq(schema.intakes.tokenHash, await hashToken(token)), eq(schema.intakes.formId, formId))
  })
  return intake ?? null
}

export async function startIntake(formId: string): Promise<Intake> {
  const token = newToken()
  const [intake] = await getDb().insert(schema.intakes)
    .values({ formId, tokenHash: await hashToken(token), answers: [] }).returning()
  ;(await cookies()).set(cookieName(formId), token, {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: COOKIE_DAYS * 24 * 60 * 60
  })
  await logEvent(formId, intake.id, 'started')
  return intake
}

/**
 * The state of an intake, worked out again from its answers. A stopped intake stays stopped even if
 * the owner later edits the question that stopped it.
 */
export function intakeState(gate: GateSettings, intake: Intake): GateState {
  const state = evaluateGate(gate, intake.answers)
  if (intake.blockedAt && state.status !== 'blocked') {
    return { status: 'invalid', reason: 'This check was stopped.' }
  }
  return state
}

/** The gate for everything after it: null unless the recorded answers really pass. */
export async function passedIntake(form: GuidedForm): Promise<Intake | null> {
  const intake = await currentIntake(form.id)
  if (!intake || intake.blockedAt) return null
  return intakeState(form.schema.flow.gate, intake).status === 'passed' ? intake : null
}

/** Saves new answers, but never onto a stopped intake and never over a newer change. */
export async function saveAnswers(form: GuidedForm, intake: Intake, answers: GateAnswer[]): Promise<Intake | null> {
  const state = evaluateGate(form.schema.flow.gate, answers)
  const { intakes } = schema
  const [saved] = await getDb().update(intakes)
    .set({ answers, blockedAt: state.status === 'blocked' ? new Date() : null })
    .where(and(eq(intakes.id, intake.id), isNull(intakes.blockedAt), eq(intakes.updatedAt, intake.updatedAt)))
    .returning()
  if (!saved) return null
  if (state.status === 'blocked') await logEvent(form.id, intake.id, 'blocked', state.question.label)
  if (state.status === 'caution') await logEvent(form.id, intake.id, 'cautioned', state.question.label)
  if (state.status === 'passed') await logEvent(form.id, intake.id, 'passed')
  return saved
}

export type IntakeView =
  | { step: 'start' }
  | { step: 'question'; question: ReturnType<typeof publicQuestion>; number: number; canGoBack: boolean }
  | { step: 'caution'; heading: string; message: string; acknowledgment: string; booking: Booking | null; questionId: string }
  | { step: 'stopped'; heading: string; message: string; booking: Booking | null; canRestart: boolean }
  | { step: 'passed' }

interface Booking { url: string; label: string }

/** The only thing the browser is told. It carries no rules, no outcomes and nothing about checkout. */
export function intakeView(gate: GateSettings, intake: Intake | null): IntakeView {
  if (!intake) return { step: 'start' }
  const booking = gate.bookingUrl ? { url: gate.bookingUrl, label: gate.bookingLabel || 'Book a consultation' } : null
  const state = intakeState(gate, intake)
  switch (state.status) {
    case 'question':
      return { step: 'question', question: publicQuestion(state.question), number: state.position + 1, canGoBack: state.position > 0 }
    case 'caution':
      return { step: 'caution', heading: gate.yellowHeading, message: state.message, acknowledgment: gate.acknowledgment, booking, questionId: state.question.id }
    case 'blocked':
      return { step: 'stopped', heading: gate.redHeading, message: state.message, booking, canRestart: gate.allowRestart }
    case 'passed':
      return { step: 'passed' }
    case 'invalid':
      // The owner changed the questions half way through, or the intake was stopped under old rules.
      return intake.blockedAt
        ? { step: 'stopped', heading: gate.redHeading, message: '', booking, canRestart: gate.allowRestart }
        : { step: 'start' }
  }
}
