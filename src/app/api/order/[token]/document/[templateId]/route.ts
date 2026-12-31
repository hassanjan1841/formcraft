import { buildDocument, findOrder, isComplete, isUnlocked, orderTemplates } from '@/lib/flow/orders'
import { downloadResponse } from '@/lib/flow/download'
import { fail } from '@/lib/http'

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; templateId: string }> }) {
  const { token, templateId } = await params
  const found = await findOrder(token)
  if (!found) return fail('Order not found', 404)
  if (!isUnlocked(found.order)) return fail('This order has not been paid yet.', 402)
  if (!isComplete(found.form, found.order)) return fail('Please finish the interview first.', 409)
  const template = (await orderTemplates(found.order)).find(t => t.id === templateId)
  if (!template) return fail('Document not found', 404)
  return downloadResponse(await buildDocument(found.order, template), template.name, template.kind)
}
