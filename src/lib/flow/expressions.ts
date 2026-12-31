import type { AnswerValue, InterviewValues } from '@/types/flow'

const TOKEN = /\{([a-z0-9_]+)(?:(=|\|)([^{}]*))?\}/gi

export function longDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })
}

function addDays(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function usDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return match ? `${match[2]}/${match[3]}/${match[1]}` : value
}

export function asText(value: AnswerValue | undefined): string {
  if (value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}

/**
 * Fills an expression from the interview answers:
 *   {plaintiff_name}         the answer
 *   {filed_on|long}          June 3, 2026
 *   {filed_on|us}            06/03/2026
 *   {court_name|upper}       capital letters
 *   {notice_date|+30}        the date 30 days later, written out
 *   {defendant_abroad=Yes}   "Yes" when it matches, otherwise empty (for tick boxes)
 *   {defendant_abroad=Yes?60:30}   one text when it matches, another when it does not
 */
export function fillExpression(expression: string, values: InterviewValues): string {
  return expression.replace(TOKEN, (_whole, key: string, operator?: string, argument?: string) => {
    const text = asText(values[key])
    if (operator === '=') {
      const choice = /^(.*?)\?(.*?):(.*)$/.exec(argument ?? '')
      if (choice) return text === choice[1] ? choice[2] : choice[3]
      return text === argument ? 'Yes' : ''
    }
    if (operator === '|') {
      const days = /^\+(\d{1,4})$/.exec(argument ?? '')
      if (days) return text && longDate(addDays(text, Number(days[1])))
      if (argument === 'long') return text && longDate(text)
      if (argument === 'us') return text && usDate(text)
      if (argument === 'upper') return text.toUpperCase()
    }
    return text
  })
}

export function keysIn(expression: string): string[] {
  return [...expression.matchAll(TOKEN)].map(match => match[1])
}
