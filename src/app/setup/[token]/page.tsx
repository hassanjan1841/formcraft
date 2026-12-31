import type { Metadata } from 'next'
import { SetupForm } from '@/components/SetupForm'

export const metadata: Metadata = { title: 'Choose your password', referrer: 'no-referrer', robots: { index: false } }

export default async function SetupPage({ params }: { params: Promise<{ token: string }> }) {
  return <SetupForm token={(await params).token} />
}
