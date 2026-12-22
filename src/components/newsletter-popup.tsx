'use client'

// First-visit newsletter popup: "5% off your first order".
//  - Opens once, ~8s after load or on desktop exit-intent (whichever is first, never before 4s).
//  - Never on checkout, auth, order-confirmation, /admin or /dev.
//  - Dismissed: quiet for 30 days. Subscribed: never again (localStorage 'belluxe-newsletter').
//  - Posts to POST /api/newsletter; the single-use code is emailed only (never shown here).
//  - Native <dialog> modal with role/aria attributes, a Tab focus trap, Esc to close and focus restore.
//    Motion is `motion-safe` only (plus the global prefers-reduced-motion rules in styles.css).
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { consentBannerWait } from '@/lib/consent'
import { isSuppressed, readNewsletter, subscribeToNewsletter, writeNewsletter } from './newsletter-client'
import { inputClass, kicker, primary } from './ui'
import { useSession } from './use-session'

const OPEN_AFTER_MS = 8000
const MIN_DWELL_MS = 4000
const RETRY_MS = 3000
const SHOWN_KEY = 'belluxe-popup-shown'
const BLOCKED_PREFIXES = ['/checkout', '/login', '/signup', '/forgot-password', '/order-confirmation', '/admin', '/dev']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const isBlocked = (path: string) => BLOCKED_PREFIXES.some(p => path === p || path.startsWith(`${p}/`))

export default function NewsletterPopup({ percent = 5 }: { percent?: number }) {
  const pathname = usePathname() ?? '/'
  const blocked = isBlocked(pathname)
  const session = useSession()
  const [open, setOpen] = useState(false)
  // Signed-in customers who already used their first-order discount have no use for the offer.
  const eligible = session !== undefined && !(session.signedIn && !session.firstOrderDiscountAvailable)

  useEffect(() => {
    if (open || blocked || !eligible) return
    if (isSuppressed(readNewsletter())) return
    try { if (sessionStorage.getItem(SHOWN_KEY)) return } catch { /* storage unavailable: still allow once */ }

    const started = Date.now()
    let retry: ReturnType<typeof setTimeout> | undefined
    let fired = false
    const stop = () => {
      clearTimeout(timer)
      if (retry) clearTimeout(retry)
      document.documentElement.removeEventListener('mouseleave', onLeave)
    }
    const tryOpen = () => {
      if (fired) return
      // Stay behind the cookie banner until it is decided, or for at most 10s after it appeared.
      const bannerWait = consentBannerWait()
      if (bannerWait > 0) {
        if (retry) clearTimeout(retry)
        retry = setTimeout(tryOpen, Math.min(RETRY_MS, bannerWait))
        return
      }
      // Do not interrupt a drawer, a lightbox or someone who is typing.
      const active = document.activeElement?.tagName
      if (document.querySelector('dialog[open]') || active === 'INPUT' || active === 'TEXTAREA' || active === 'SELECT') {
        if (retry) clearTimeout(retry)
        retry = setTimeout(tryOpen, RETRY_MS)
        return
      }
      fired = true
      stop()
      try { sessionStorage.setItem(SHOWN_KEY, '1') } catch { /* ignore */ }
      setOpen(true)
    }
    const onLeave = (e: MouseEvent) => { if (e.clientY <= 0 && Date.now() - started >= MIN_DWELL_MS) tryOpen() }
    const timer = setTimeout(tryOpen, OPEN_AFTER_MS)
    // Exit intent only makes sense with a mouse.
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) document.documentElement.addEventListener('mouseleave', onLeave)
    return stop
  }, [open, blocked, eligible])

  useEffect(() => { if (blocked) setOpen(false) }, [blocked])

  function dismiss() {
    if (readNewsletter()?.state !== 'subscribed') writeNewsletter({ state: 'dismissed', at: Date.now() })
    setOpen(false)
  }

  if (!open || blocked) return null
  return <PopupDialog percent={percent} onDismiss={dismiss} onSubscribed={() => writeNewsletter({ state: 'subscribed', at: Date.now() })} />
}

function PopupDialog({ percent, onDismiss, onSubscribed }: { percent: number; onDismiss: () => void; onSubscribed: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const descId = useId()
  const errorId = useId()
  const inputId = useId()
  const [email, setEmail] = useState('')
  const [phase, setPhase] = useState<'form' | 'sending' | 'done'>('form')
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ already?: boolean }>({})

  // Modal lifecycle: open, lock scroll, focus the email field, and restore everything on close.
  useEffect(() => {
    const dialog = dialogRef.current
    const opener = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    dialog?.showModal()
    document.body.style.overflow = 'hidden'
    emailRef.current?.focus()
    return () => {
      dialog?.close()
      document.body.style.overflow = overflow
      opener?.focus?.()
    }
  }, [])

  useEffect(() => { if (phase === 'done') headingRef.current?.focus() }, [phase])

  // Keep Tab inside the dialog (belt and braces on top of the browser's modal behaviour).
  function onKeyDown(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.key !== 'Tab') return
    const box = dialogRef.current
    if (!box) return
    const nodes = Array.from(box.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
    if (!nodes.length) { e.preventDefault(); return }
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    const active = document.activeElement
    const outside = !box.contains(active)
    if (e.shiftKey && (active === first || outside)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && (active === last || outside)) { e.preventDefault(); first.focus() }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // Honeypot: real people never see this field.
    if (String(new FormData(e.currentTarget).get('website') ?? '')) { setPhase('done'); return }
    const value = email.trim()
    if (!EMAIL.test(value)) { setError('Enter a valid email address.'); emailRef.current?.focus(); return }
    setError('')
    setPhase('sending')
    const res = await subscribeToNewsletter(value, 'popup')
    if (!res.ok) { setPhase('form'); setError(res.error); emailRef.current?.focus(); return }
    setResult({ already: res.already })
    setPhase('done')
    onSubscribed()
  }

  return <dialog
    ref={dialogRef}
    role="dialog"
    aria-modal="true"
    aria-labelledby={titleId}
    aria-describedby={descId}
    onCancel={e => { e.preventDefault(); onDismiss() }}
    onClick={e => { if (e.target === e.currentTarget) onDismiss() }}
    onKeyDown={onKeyDown}
    className="m-auto max-h-[92dvh] w-[min(92vw,26rem)] overflow-y-auto rounded-3xl border border-line bg-paper p-0 text-ink shadow-2xl backdrop:bg-black/60 motion-safe:animate-[page-in_.35s_ease-out]">
    <div className="relative">
      <button type="button" onClick={onDismiss} aria-label="Close" className="absolute top-3 right-3 z-10 grid size-10 place-items-center rounded-full text-paper hover:bg-paper/15">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 5 14 14M19 5 5 19" /></svg>
      </button>

      <div className="rounded-t-3xl bg-ink px-7 pt-9 pb-7 text-paper">
        <p className={`${kicker} opacity-70`}>Welcome to Belluxe Studios</p>
        <h2 id={titleId} ref={headingRef} tabIndex={-1} className="mt-3 outline-none">
          <span className="block font-editorial text-[5.5rem] leading-[.9]">{percent}%</span>
          <span className="mt-2 block font-editorial text-3xl leading-tight">{phase === 'done' ? (result.already ? 'Welcome back' : 'You’re on the list') : 'off your first order'}</span>
        </h2>
      </div>

      <div className="px-7 pt-6 pb-7">
        {phase !== 'done' ? <>
          <p id={descId} className="text-sm leading-relaxed text-muted">Join the Belluxe list for early access to drops and a single-use {percent}% code, sent straight to your inbox.</p>
          <form onSubmit={submit} noValidate className="mt-5 grid gap-3">
            <label htmlFor={inputId} className="grid gap-1.5 text-sm font-semibold">Email address
              <input
                ref={emailRef}
                id={inputId}
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                value={email}
                onChange={e => { setEmail(e.target.value); if (error) setError('') }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                className={inputClass}
              />
            </label>
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><input name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></div>
            {error && <p id={errorId} role="alert" className="text-sm text-danger">{error}</p>}
            <button type="submit" disabled={phase === 'sending'} className={`${primary} w-full`}>{phase === 'sending' ? 'Sending…' : `Get my ${percent}% code`}</button>
            <button type="button" onClick={onDismiss} className="min-h-11 text-sm text-muted underline underline-offset-4 hover:text-ink">No thanks</button>
          </form>
          <p className="mt-2 text-xs leading-relaxed text-muted">Marketing emails only. Unsubscribe any time. Valid on your first order.</p>
        </> : <div role="status" aria-live="polite">
          <p id={descId} className="text-sm leading-relaxed text-muted">{result.already ? 'This email is already on the list. ' : ''}Check your inbox for your {percent}% code. If it is not there, look in spam or promotions.</p>
          <Link href="/shop" onClick={onDismiss} className={`${primary} mt-5 w-full`}>Start shopping</Link>
        </div>}
      </div>
    </div>
  </dialog>
}
