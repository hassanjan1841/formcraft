import type { AnswerRule, GateAnswer, GateQuestion, GateSettings } from '@/types/flow'

/**
 * The one place that decides whether a visitor may reach checkout.
 *
 * It never trusts a stored "passed" flag. Every caller hands over the recorded answers and the
 * whole path is walked again from the first question, so a red answer anywhere on the path always
 * wins and an answer that belongs to no reachable question counts for nothing.
 */
export type GateState =
  | { status: 'question'; question: GateQuestion; position: number }
  | { status: 'caution'; question: GateQuestion; message: string; position: number }
  | { status: 'blocked'; question: GateQuestion; message: string; position: number }
  | { status: 'passed'; position: number }
  | { status: 'invalid'; reason: string }

export function ruleFor(question: GateQuestion, value: string | number): AnswerRule | null {
  if (question.type === 'choice') {
    return question.options.find(option => option.id === value) ?? null
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  if (question.min !== undefined && value < question.min) return null
  if (question.max !== undefined && value > question.max) return null
  const match = question.rules.find(rule => {
    switch (rule.operator) {
      case 'lt': return value < rule.value
      case 'lte': return value <= rule.value
      case 'gt': return value > rule.value
      case 'gte': return value >= rule.value
      case 'eq': return value === rule.value
    }
  })
  return match ?? { outcome: 'green' }
}

export function evaluateGate(gate: Pick<GateSettings, 'questions'>, answers: GateAnswer[]): GateState {
  const { questions } = gate
  if (questions.length === 0) return { status: 'invalid', reason: 'This form has no questions yet.' }

  let index = 0
  for (let position = 0; position <= questions.length; position++) {
    const question = questions[index]
    const answer = answers[position]

    if (!answer) return { status: 'question', question, position }
    if (answer.questionId !== question.id) return { status: 'invalid', reason: 'Answers are out of order.' }

    const rule = ruleFor(question, answer.value)
    if (!rule) return { status: 'invalid', reason: 'That answer is not one of the choices.' }

    if (rule.outcome === 'red') {
      return { status: 'blocked', question, message: rule.message ?? '', position }
    }
    if (rule.outcome === 'yellow' && !answer.acknowledged) {
      return { status: 'caution', question, message: rule.message ?? '', position }
    }

    if (rule.next === 'pass') return finish(answers, position + 1)
    const nextIndex = rule.next ? questions.findIndex(q => q.id === rule.next) : index + 1
    if (nextIndex >= questions.length) return finish(answers, position + 1)
    // Jumps may only go forward, so a path can never loop or skip back over a stop.
    if (nextIndex <= index) return { status: 'invalid', reason: 'A rule points to an earlier question.' }
    index = nextIndex
  }
  return { status: 'invalid', reason: 'The questions never reach an end.' }
}

function finish(answers: GateAnswer[], used: number): GateState {
  if (answers.length > used) return { status: 'invalid', reason: 'There are answers past the end.' }
  return { status: 'passed', position: used }
}

/** Problems that would make a published gate leak or get stuck. Empty means it is safe to publish. */
export function checkGate(gate: GateSettings): string[] {
  const problems: string[] = []
  const ids = gate.questions.map(q => q.id)
  if (ids.length === 0) problems.push('Add at least one question to the gate.')
  if (new Set(ids).size !== ids.length) problems.push('Two gate questions share the same id.')

  gate.questions.forEach((question, index) => {
    const name = `Question ${index + 1}`
    if (!question.label.trim()) problems.push(`${name} has no text.`)
    if (question.type === 'choice' && question.options.length < 2) problems.push(`${name} needs at least two answers.`)
    const rules: AnswerRule[] = question.type === 'choice' ? question.options : question.rules
    rules.forEach(rule => {
      if (rule.outcome !== 'green' && !rule.message?.trim()) {
        problems.push(`${name} has a ${rule.outcome} answer with no message.`)
      }
      if (rule.next && rule.next !== 'pass' && ids.indexOf(rule.next) <= index) {
        problems.push(`${name} jumps to a question that is missing or comes earlier.`)
      }
    })
    if (question.type === 'choice' && question.options.some(option => !option.label.trim())) {
      problems.push(`${name} has an answer with no text.`)
    }
  })
  return problems
}

/** What the browser may know about a question: never the outcomes, rules, messages or jumps. */
export function publicQuestion(question: GateQuestion) {
  const base = { id: question.id, label: question.label, help: question.help ?? '' }
  return question.type === 'choice'
    ? { ...base, type: 'choice' as const, options: question.options.map(({ id, label }) => ({ id, label })) }
    : { ...base, type: 'number' as const, unit: question.unit ?? '', min: question.min, max: question.max }
}
