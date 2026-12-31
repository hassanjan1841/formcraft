import Link from 'next/link'
import { buttonClass } from '@/components/ui/controls'
import { currentUserId } from '@/lib/auth'

const steps = [
  { title: 'Qualify', text: 'Ask one question at a time. Green answers continue, yellow ones pause for a warning, red ones stop. The server decides, so a stopped visitor never reaches checkout.' },
  { title: 'Sell', text: 'Offer document packages and services. Payments go through Stripe into your own account.' },
  { title: 'Fill', text: 'A guided interview puts each answer in the right place in your PDF and Word templates.' },
  { title: 'Deliver', text: 'The visitor downloads the finished documents with your filing instructions, ready to print.' }
]

export default async function HomePage() {
  const signedIn = !!(await currentUserId())
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <p className="text-lg font-semibold text-slate-900">FormCraft</p>
        <nav className="flex gap-2">
          {signedIn
            ? <Link href="/dashboard" className={buttonClass('primary', 'sm')}>Dashboard</Link>
            : <>
                <Link href="/login" className={buttonClass('quiet', 'sm')}>Sign in</Link>
                <Link href="/signup" className={buttonClass('primary', 'sm')}>Create an account</Link>
              </>}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-14 sm:pt-24">
        <h1 className="max-w-3xl text-balance text-4xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-5xl">
          From first question to finished document
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
          FormCraft checks whether a visitor qualifies, takes the payment, and fills in their paperwork. Simple contact forms and surveys work too.
        </p>
        <div className="mt-8"><Link href={signedIn ? '/dashboard' : '/signup'} className={buttonClass('primary')}>{signedIn ? 'Open your forms' : 'Build your first intake'}</Link></div>
        <ol className="mt-20 grid gap-x-10 gap-y-8 border-t border-slate-200 pt-10 sm:grid-cols-2">
          {steps.map((step, index) => (
            <li key={step.title}>
              <h2 className="font-semibold text-slate-900">{index + 1}. {step.title}</h2>
              <p className="mt-1.5 leading-relaxed text-slate-600">{step.text}</p>
            </li>
          ))}
        </ol>
      </main>
    </div>
  )
}
