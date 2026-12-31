import { buildOrderPacket, findOrder, isComplete, isUnlocked } from '@/lib/flow/orders'
import { downloadResponse } from '@/lib/flow/download'
import { fail } from '@/lib/http'

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const found = await findOrder((await params).token)
  if (!found) return fail('Order not found', 404)
  if (!isUnlocked(found.order)) return fail('This order has not been paid yet.', 402)
  if (!isComplete(found.form, found.order)) return fail('Please finish the interview first.', 409)
  return downloadResponse(await buildOrderPacket(found.form, found.order), `${found.order.product.name} packet`, 'pdf')
}
