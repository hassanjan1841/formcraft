import { and, desc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb, schema } from '@/db'
import { currentUserId } from '@/lib/auth'
import { fail } from '@/lib/http'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await currentUserId()
  if (!userId) return fail('Unauthorized', 401)
  const { id } = await params
  const { forms, submissions } = schema
  const form = await getDb().query.forms.findFirst({ where: and(eq(forms.id, id), eq(forms.userId, userId)), columns: { id: true } })
  if (!form) return fail('Not found', 404)
  return NextResponse.json(await getDb().query.submissions.findMany({
    where: eq(submissions.formId, id), orderBy: desc(submissions.createdAt), limit: 1000
  }))
}
