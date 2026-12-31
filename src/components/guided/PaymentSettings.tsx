'use client'
import { useEffect, useState } from 'react'
import { Button, inputClass, Notice } from '@/components/ui/controls'
import { useConfirmDialog } from '@/components/ui/ConfirmDialog'
import { api } from '@/lib/api'
import { Panel } from './parts'

interface Status { connected: boolean; mode?: 'test' | 'live'; ending?: string; webhook?: boolean }

export function PaymentSettings() {
  const { confirm } = useConfirmDialog()
  const [status, setStatus] = useState<Status | null>(null)
  const [secretKey, setSecretKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = () => api<Status>('/api/payments').then(({ ok, data }) => ok ? setStatus(data) : setError(data.error ?? 'Could not load.'))
  useEffect(() => { load() }, [])

  async function connect(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { ok, data } = await api('/api/payments', 'PUT', { secretKey })
    if (ok) { setSecretKey(''); await load() } else setError(data.error ?? 'Stripe was not connected.')
    setBusy(false)
  }

  async function disconnect() {
    if (!(await confirm({ title: 'Disconnect Stripe', message: 'Paid packages stop working until you connect it again.' }))) return
    await api('/api/payments', 'DELETE')
    await load()
  }

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Payments</h1>
      {error && <Notice tone="red">{error}</Notice>}
      {status?.connected && (
        <Panel title={`Stripe is connected in ${status.mode} mode`} hint={`Secret key ending in ${status.ending}`} action={<Button look="danger" size="sm" onClick={disconnect}>Disconnect</Button>}>
          <p className="text-sm text-slate-700">
            {status.webhook ? 'Stripe tells FormCraft about each payment by itself.' : 'This key may not manage webhooks, so each payment is confirmed when the buyer returns from Stripe.'}
            {status.mode === 'test' && ' Test mode takes no real money.'}
          </p>
        </Panel>
      )}
      {status && !status.connected && (
        <Panel title="Connect your Stripe account" hint="Money goes straight to your account. The key is encrypted and never shown again.">
          <form onSubmit={connect} className="space-y-4">
            <label className="block space-y-2">
              <span className="block text-sm font-medium text-slate-700">Secret key, from Developers and then API keys in Stripe</span>
              <input type="password" required autoComplete="off" placeholder="sk_test_…" value={secretKey} onChange={event => setSecretKey(event.target.value)} className={inputClass} />
            </label>
            <Button type="submit" disabled={busy || !secretKey}>{busy ? 'Checking with Stripe…' : 'Connect'}</Button>
          </form>
        </Panel>
      )}
    </div>
  )
}
