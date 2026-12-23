// Loading indicators shared by every form. No hooks, so these work in server and client components.
import type { ButtonHTMLAttributes, ReactNode } from 'react'

/** A small ring. Inherits the text colour, so it works on dark and light buttons. Hidden from screen readers (the button says "aria-busy"). */
export function Spinner({ className = 'size-4' }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={`${className} shrink-0 animate-spin motion-reduce:animate-none`}>
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity=".25" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
}

/**
 * A submit button that shows its own loading state: disabled, `aria-busy`, a spinner, and the pending label.
 * The idle and pending labels sit in the same grid cell, so the button never changes width when it starts loading.
 */
export function SubmitButton({ pending, pendingLabel, children, className = '', disabled, type = 'submit', ...rest }: {
  pending: boolean
  /** Text while loading, e.g. "Signing in…". Defaults to the normal label. */
  pendingLabel?: string
  children: ReactNode
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return <button type={type} disabled={disabled || pending} aria-busy={pending} className={`${className} disabled:cursor-not-allowed`} {...rest}>
    <span className="inline-grid items-center justify-items-center">
      <span className={`col-start-1 row-start-1 inline-flex items-center justify-center gap-2 ${pending ? 'invisible' : ''}`}>{children}</span>
      {pending && <span className="col-start-1 row-start-1 inline-flex items-center justify-center gap-2"><Spinner />{pendingLabel ?? children}</span>}
    </span>
  </button>
}
