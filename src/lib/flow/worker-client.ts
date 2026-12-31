import type { InterviewValues, TemplateInfo } from '@/types/flow'
import type { PacketInput } from './documents'

/**
 * Password hashing and document building need more processor time than a page request gets on the
 * free Cloudflare plan, so they run in a Durable Object (worker.ts), which has its own allowance.
 */
export interface HeavyWorkApi {
  hashPassword(password: string): Promise<string>
  verifyPassword(password: string, stored: string): Promise<boolean>
  readFields(kind: TemplateInfo['kind'], bytes: Uint8Array): Promise<TemplateInfo['fields']>
  fill(kind: TemplateInfo['kind'], bytes: Uint8Array, mapping: Record<string, string>, values: InterviewValues): Promise<Uint8Array>
  packet(input: PacketInput): Promise<Uint8Array>
}
