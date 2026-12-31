import { NextResponse } from 'next/server'
import { z } from 'zod'
import { ruleFor } from '@/lib/flow/gate'
import {
  currentIntake, intakeState, intakeView, loadGuidedForm, logEvent, saveAnswers, startIntake
} from '@/lib/flow/intake'
import { fail, isForeignOrigin, readBody } from '@/lib/http'
import { clientIp, withinLimit } from '@/lib/rate-limit'

type Context = { params: Promise<{ formId: string }> }

const action = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start') }),
  z.object({ action: z.literal('restart') }),
  z.object({ action: z.literal('back') }),
  z.object({ action: z.literal('answer'), questionId: z.string().max(64), value: z.union([z.string().max(64), z.number()]) }),
  z.object({ action: z.literal('acknowledge'), questionId: z.string().max(64) })
])

export async function GET(_req: Request, { params }: Context) {
  const form = await loadGuidedForm((await params).formId)
  if (!form) return fail('Form not found', 404)
  return NextResponse.json(intakeView(form.schema.flow.gate, await currentIntake(form.id)))
}

export async function POST(req: Request, { params }: Context) {
  if (isForeignOrigin(req)) return fail('Not allowed', 403)
  const form = await loadGuidedForm((await params).formId)
  if (!form) return fail('Form not found', 404)
  const body = await readBody(req, action)
  if (!body) return fail('That request was not understood.', 400)
  const { gate } = form.schema.flow

  if (body.action === 'start' || body.action === 'restart') {
    const existing = await currentIntake(form.id)
    const stopped = !!existing?.blockedAt
    // A stopped visitor only starts over where the owner allows it, and always from question one.
    if (stopped && !gate.allowRestart) return NextResponse.json(intakeView(gate, existing))
    if (existing && !stopped && body.action === 'start' && intakeState(gate, existing).status !== 'invalid') {
      return NextResponse.json(intakeView(gate, existing))
    }
    if (!(await withinLimit(`start:${clientIp(req.headers)}`, 60, 60 * 60))) {
      return fail('Too many attempts. Please try again in an hour.', 429)
    }
    return NextResponse.json(intakeView(gate, await startIntake(form.id)))
  }

  const intake = await currentIntake(form.id)
  if (!intake) return fail('Please start the questions first.', 409, { view: intakeView(gate, null) })
  const state = intakeState(gate, intake)
  const outOfStep = () => fail('That step is no longer open.', 409, { view: intakeView(gate, intake) })
  if (intake.blockedAt || state.status === 'blocked' || state.status === 'invalid') return outOfStep()

  let answers = intake.answers
  if (body.action === 'back') {
    if (answers.length === 0) return outOfStep()
    answers = answers.slice(0, -1)
  } else if (body.action === 'answer') {
    if (state.status !== 'question' || state.question.id !== body.questionId) return outOfStep()
    if (!ruleFor(state.question, body.value)) return fail('Please pick one of the answers.', 422)
    answers = [...answers, { questionId: body.questionId, value: body.value }]
  } else {
    if (state.status !== 'caution' || state.question.id !== body.questionId) return outOfStep()
    answers = answers.map((answer, index) => index === answers.length - 1 ? { ...answer, acknowledged: true } : answer)
    await logEvent(form.id, intake.id, 'acknowledged', state.question.label)
  }

  const saved = await saveAnswers(form, intake, answers)
  if (!saved) return fail('This check changed in another tab.', 409, { view: intakeView(gate, await currentIntake(form.id)) })
  return NextResponse.json(intakeView(gate, saved))
}
