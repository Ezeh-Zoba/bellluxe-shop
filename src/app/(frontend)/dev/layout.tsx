import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { devToolsAllowed } from './guard'

// Everything under /dev is a developer tool: never indexed, and hidden on a real
// production deployment (see ./guard.ts).
export const metadata: Metadata = { robots: { index: false, follow: false } }

export default function DevLayout({ children }: { children: ReactNode }) {
  if (!devToolsAllowed()) notFound()
  return children
}
