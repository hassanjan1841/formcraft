import type { ReactNode } from 'react'

const stages = ['Check', 'Choose', 'Answer', 'Download'] as const

/** The frame around every page a visitor sees. `stage` is left out while they may still be stopped. */
export function FlowShell({ title, stage, disclaimer, children }: {
  title: string
  stage?: (typeof stages)[number]
  disclaimer?: string
  children: ReactNode
}) {
  const current = stage ? stages.indexOf(stage) : -1
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4">
          <p className="font-semibold text-slate-900">{title}</p>
          {stage && (
            <ol className="flex gap-4 text-sm">
              {stages.map((name, index) => (
                <li key={name} aria-current={index === current ? 'step' : undefined}
                  className={index === current ? 'font-semibold text-blue-700' : index < current ? 'text-slate-700' : 'text-slate-400'}>
                  {name}
                </li>
              ))}
            </ol>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10 sm:py-14">{children}</main>
      {disclaimer && (
        <footer className="mx-auto w-full max-w-2xl px-5 pb-10 text-xs leading-relaxed text-slate-500">{disclaimer}</footer>
      )}
    </div>
  )
}
