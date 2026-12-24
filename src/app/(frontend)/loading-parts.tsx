// Shared frame for the storefront loading screens. A route's page draws its own header, so while the page streams in
// this reserves the same header height (no layout shift) and announces "Loading…" once to screen readers.
import type { ReactNode } from 'react'

export function LoadingFrame({ children }: { children: ReactNode }) {
  return <div role="status" aria-live="polite" aria-busy="true">
    <span className="sr-only">Loading…</span>
    <div aria-hidden="true">
      <div className="h-(--header-h) border-b border-line/60" />
      {children}
    </div>
  </div>
}

export const Block = ({ className = '' }: { className?: string }) => <div className={`skeleton ${className}`} />
