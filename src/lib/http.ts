import { NextResponse } from 'next/server'
import type { ZodType } from 'zod'

export function fail(error: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, ...extra }, { status })
}

export async function readBody<T>(req: Request, shape: ZodType<T>): Promise<T | null> {
  const parsed = shape.safeParse(await req.json().catch(() => null))
  return parsed.success ? parsed.data : null
}

/** Browsers always send Origin on a cross-site POST, so a foreign one is refused before anything runs. */
export function isForeignOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  return !!origin && new URL(origin).host !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host'))
}
