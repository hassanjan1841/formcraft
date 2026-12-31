'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Notice } from '@/components/ui/controls'
import { api } from '@/lib/api'
import type { StarterName } from '@/starters'

export function NewIntakeButtons() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function create(starter: StarterName) {
    setBusy(true)
    const { ok, data } = await api<{ id: string }>('/api/forms', 'POST', { action: 'guided', starter })
    if (ok) return router.push(`/dashboard/forms/${data.id}`)
    setError(data.error ?? 'The intake was not created.')
    setBusy(false)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => create('waiver-of-service')}>Start from waiver of service</Button>
        <Button look="secondary" size="sm" disabled={busy} onClick={() => create('blank')}>Start empty</Button>
      </div>
      {error && <Notice tone="red">{error}</Notice>}
    </div>
  )
}
