/** What an answer does to the visitor: carry on, pause with a warning, or stop for good. */
export type Outcome = 'green' | 'yellow' | 'red'

/** The id of a later question, or 'pass' to finish the gate early. Empty means the next question in the list. */
export type NextStep = string

export interface AnswerRule {
  outcome: Outcome
  /** Shown on the caution screen (yellow) or the stop screen (red). */
  message?: string
  next?: NextStep
}

export interface GateOption extends AnswerRule {
  id: string
  label: string
}

export type NumberOperator = 'lt' | 'lte' | 'gt' | 'gte' | 'eq'

export interface NumberRule extends AnswerRule {
  id: string
  operator: NumberOperator
  value: number
}

export interface ChoiceQuestion {
  id: string
  type: 'choice'
  label: string
  help?: string
  options: GateOption[]
}

export interface NumberQuestion {
  id: string
  type: 'number'
  label: string
  help?: string
  unit?: string
  min?: number
  max?: number
  /** Checked in order, first match wins. No match means green. */
  rules: NumberRule[]
}

export type GateQuestion = ChoiceQuestion | NumberQuestion

export interface GateSettings {
  heading: string
  intro: string
  startLabel: string
  bookingUrl?: string
  bookingLabel?: string
  acknowledgment: string
  redHeading: string
  yellowHeading: string
  /** Lets a stopped visitor begin a new check from question one. The stopped one stays stopped. */
  allowRestart: boolean
  questions: GateQuestion[]
}

export interface Product {
  id: string
  kind: 'documents' | 'service'
  name: string
  description: string
  /** In the smallest unit of the currency. 0 means free, which skips Stripe. */
  price: number
  /** documents: which templates the buyer receives. */
  documentIds?: string[]
  /** service: where the buyer books after paying. */
  bookingUrl?: string
}

export type InterviewFieldType = 'text' | 'textarea' | 'email' | 'date' | 'number' | 'select' | 'checkbox'

export interface InterviewField {
  id: string
  /** The name used in document templates, such as {plaintiff_name}. */
  key: string
  type: InterviewFieldType
  label: string
  help?: string
  required: boolean
  options?: string[]
  showIf?: { key: string; equals: string }
}

export interface InterviewStep {
  id: string
  title: string
  description?: string
  fields: InterviewField[]
}

export interface Flow {
  gate: GateSettings
  currency: string
  products: Product[]
  interview: InterviewStep[]
  /** One instruction per line; a line that starts with # is a heading. */
  instructions: string
  disclaimer: string
}

export interface TemplateInfo {
  id: string
  name: string
  kind: 'pdf' | 'docx'
  /** Field names found inside the file. */
  fields: { name: string; type: 'text' | 'checkbox' | 'choice' }[]
  /** File field name to expression, such as {court_name} or {filed_on|long}. */
  mapping: Record<string, string>
}

export type AnswerValue = string | number | boolean
export type GateAnswer = { questionId: string; value: string | number; acknowledged?: boolean }
export type InterviewValues = Record<string, AnswerValue>
