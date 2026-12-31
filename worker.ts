import { DurableObject } from 'cloudflare:workers'
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore This file is made by the OpenNext build, so it is missing until then.
import handler from './.open-next/worker.js'
import { buildPacket, fillDocx, fillPdf, readDocxFields, readPdfFields, type PacketInput } from './src/lib/flow/documents'
import type { HeavyWorkApi } from './src/lib/flow/worker-client'
import { hashPassword, verifyPassword } from './src/lib/password'
import type { InterviewValues, TemplateInfo } from './src/types/flow'

export class HeavyWork extends DurableObject implements HeavyWorkApi {
  async hashPassword(password: string) {
    return hashPassword(password)
  }

  async verifyPassword(password: string, stored: string) {
    return verifyPassword(password, stored)
  }

  async readFields(kind: TemplateInfo['kind'], bytes: Uint8Array) {
    return kind === 'pdf' ? readPdfFields(bytes) : readDocxFields(bytes)
  }

  async fill(kind: TemplateInfo['kind'], bytes: Uint8Array, mapping: Record<string, string>, values: InterviewValues) {
    return kind === 'pdf' ? fillPdf(bytes, mapping, values) : fillDocx(bytes, mapping, values)
  }

  async packet(input: PacketInput) {
    return buildPacket(input)
  }
}

export default { fetch: handler.fetch } satisfies ExportedHandler
