import type { ButtonHTMLAttributes, ReactNode } from 'react'

const looks = {
  primary: 'bg-blue-600 text-white hover:bg-blue-700',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
  quiet: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  danger: 'text-red-700 hover:bg-red-50'
}

const sizes = { md: 'min-h-11 px-5 text-base', sm: 'min-h-9 px-3 text-sm' }

export function buttonClass(look: keyof typeof looks = 'primary', size: keyof typeof sizes = 'md') {
  return `inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 ${sizes[size]} ${looks[look]}`
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: keyof typeof looks
  size?: keyof typeof sizes
}

export function Button({ look, size, className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={`${buttonClass(look, size)} ${className}`} {...props} />
}

export const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 aria-invalid:border-red-500'

export const smallInputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20'

export function Notice({ tone, children }: { tone: 'red' | 'amber' | 'green'; children: ReactNode }) {
  const tones = {
    red: 'border-red-200 bg-red-50 text-red-900',
    amber: 'border-amber-200 bg-amber-50 text-amber-950',
    green: 'border-emerald-200 bg-emerald-50 text-emerald-950'
  }
  return <div role={tone === 'red' ? 'alert' : undefined} className={`rounded-lg border px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>
}
