'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from 'next-auth/react'
import { Button, inputClass, Notice } from '@/components/ui/controls'
import { api } from '@/lib/api'

export function SetupForm({ token }: { token: string }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    const { ok, data } = await api<{ email: string }>('/api/auth/setup', 'POST', { token, password })
    if (ok) {
      await signIn('credentials', { email: data.email, password, redirect: false })
      return router.push('/dashboard')
    }
    setError(data.error ?? 'Something went wrong. Please try again.')
    setBusy(false)
  }

  return (
    <main className="mx-auto max-w-md px-5 py-20">
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">Choose your password</h1>
      <form onSubmit={save} className="space-y-5">
        <label className="block space-y-2">
          <span className="block font-medium text-slate-900">New password</span>
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} className={inputClass} />
          <span className="block text-sm text-slate-600">At least 8 characters.</span>
        </label>
        {error && <Notice tone="red">{error}</Notice>}
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save and sign in'}</Button>
      </form>
    </main>
  )
}
