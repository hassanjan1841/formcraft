'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { buttonClass } from '@/components/ui/controls'

const TRIES = 10

/** Stripe can take a few seconds to confirm, so the page asks again by itself before it gives up. */
export function PaymentPending({ formId }: { formId: string }) {
  const router = useRouter()
  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (tries >= TRIES) return
    const timer = setTimeout(() => { router.refresh(); setTries(tries + 1) }, 3000)
    return () => clearTimeout(timer)
  }, [tries, router])

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900 sm:text-3xl">
        {tries < TRIES ? 'Waiting for your payment' : 'This order has not been paid yet'}
      </h1>
      <p className="text-lg leading-relaxed text-slate-600">
        {tries < TRIES
          ? 'This page opens your documents as soon as Stripe confirms the payment.'
          : 'If you paid, keep this address and open it again in a few minutes. If you did not, go back and choose a package.'}
      </p>
      {tries >= TRIES && <Link href={`/f/${formId}/checkout`} className={buttonClass('primary')}>Back to the packages</Link>}
    </div>
  )
}
