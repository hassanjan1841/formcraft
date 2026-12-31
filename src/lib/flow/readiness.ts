import type { Flow, TemplateInfo } from '@/types/flow'
import { keysIn } from './expressions'
import { checkGate } from './gate'

/** Everything that has to be true before a guided intake may go live. */
export function checkFlow(flow: Flow, templates: Pick<TemplateInfo, 'id' | 'name' | 'mapping'>[], hasStripe: boolean): string[] {
  const problems = checkGate(flow.gate)
  const usesYellow = flow.gate.questions.some(q =>
    (q.type === 'choice' ? q.options : q.rules).some(rule => rule.outcome === 'yellow'))
  if (usesYellow && !flow.gate.acknowledgment.trim()) problems.push('Write the acknowledgment for yellow answers.')

  if (flow.products.length === 0) problems.push('Add at least one package or service to the checkout.')
  for (const product of flow.products) {
    const name = product.name.trim() || 'A package'
    if (!product.name.trim()) problems.push('A package has no name.')
    if (product.price > 0 && product.price < 50) problems.push(`${name} costs less than Stripe allows (0.50).`)
    if (product.price > 0 && !hasStripe) problems.push(`${name} has a price, so connect Stripe under Payments first.`)
    if (product.kind === 'service' && !product.bookingUrl) problems.push(`${name} needs a booking link.`)
    if (product.kind === 'documents') {
      if (!product.documentIds?.length) problems.push(`${name} has no documents.`)
      if (product.documentIds?.some(id => !templates.some(t => t.id === id))) problems.push(`${name} uses a document that was deleted.`)
    }
  }

  const keys = flow.interview.flatMap(step => step.fields.map(field => field.key))
  if (new Set(keys).size !== keys.length) problems.push('Two interview questions share the same key.')
  if (flow.products.some(p => p.kind === 'documents') && keys.length === 0) problems.push('Add the interview questions.')
  for (const step of flow.interview) {
    for (const field of step.fields) {
      if (!field.label.trim()) problems.push(`An interview question in "${step.title}" has no text.`)
      if (field.type === 'select' && !field.options?.length) problems.push(`"${field.label}" has no choices.`)
      if (field.showIf && !keys.includes(field.showIf.key)) problems.push(`"${field.label}" depends on a question that is gone.`)
    }
  }
  for (const template of templates) {
    const unknown = new Set(Object.values(template.mapping).flatMap(keysIn).filter(key => !keys.includes(key)))
    for (const key of unknown) problems.push(`${template.name} uses {${key}}, which is not in the interview.`)
  }
  return problems
}
