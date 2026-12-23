'use client'

// The one toast for the whole app (storefront and admin).
//
//   const toast = useToast()
//   toast('Address saved')                       // success (same as toast.success)
//   toast('Could not save', 'error')             // error   (same as toast.error)
//   toast.info('Sizes run small')                // neutral
//   toast.success('Added to bag', { action: { label: 'View bag', onClick: openBag } })
//
// Messages that must survive a page change (sign in, sign out, order placed) go through `flash()`: it stores the
// text in a short-lived cookie and the provider shows it once the next page is on screen. The cookie is read in the
// browser only, never in a server layout, so fixed pages stay static.
//
// The stack is a manual popover, which renders in the browser's top layer, so a toast stays visible above an open
// side sheet or dialog. Success and info toasts use a polite live region, errors an assertive one.
import { usePathname } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export type ToastTone = 'ok' | 'error' | 'info'
export type ToastOptions = {
  /** An optional button on the toast ("View bag", "Undo"). Clicking it closes the toast. */
  action?: { label: string; onClick: () => void }
  /** Milliseconds before it closes by itself. Defaults: 3200 success/info, 6000 with an action, 7000 error. */
  duration?: number
}
type Item = { id: number; msg: string; tone: ToastTone; opts: ToastOptions }

export type ToastFn = {
  (msg: string, tone?: ToastTone, opts?: ToastOptions): void
  success: (msg: string, opts?: ToastOptions) => void
  error: (msg: string, opts?: ToastOptions) => void
  info: (msg: string, opts?: ToastOptions) => void
}

const make = (show: (msg: string, tone?: ToastTone, opts?: ToastOptions) => void): ToastFn =>
  Object.assign((msg: string, tone: ToastTone = 'ok', opts?: ToastOptions) => show(msg, tone, opts), {
    success: (msg: string, opts?: ToastOptions) => show(msg, 'ok', opts),
    error: (msg: string, opts?: ToastOptions) => show(msg, 'error', opts),
    info: (msg: string, opts?: ToastOptions) => show(msg, 'info', opts),
  })

const ToastCtx = createContext<ToastFn>(make(() => {}))
export const useToast = () => useContext(ToastCtx)

/* ---------- Flash: a message for the page after the next navigation ---------- */
const FLASH_COOKIE = 'belluxe-flash'
const FLASH_EVENT = 'belluxe:flash'

/** Call right before `router.push(...)` / a redirect. The next page shows the toast once. Text only, never personal data. */
export function flash(text: string, tone: ToastTone = 'ok') {
  if (typeof document === 'undefined') return
  try {
    document.cookie = `${FLASH_COOKIE}=${encodeURIComponent(JSON.stringify({ t: text.slice(0, 200), k: tone }))}; Max-Age=60; Path=/; SameSite=Lax`
    window.dispatchEvent(new Event(FLASH_EVENT))
  } catch { /* cookies blocked: the toast is simply skipped */ }
}

function takeFlash(): { text: string; tone: ToastTone } | null {
  if (typeof document === 'undefined') return null
  const hit = document.cookie.split('; ').find(c => c.startsWith(`${FLASH_COOKIE}=`))
  if (!hit) return null
  document.cookie = `${FLASH_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`
  try {
    const v = JSON.parse(decodeURIComponent(hit.slice(FLASH_COOKIE.length + 1))) as { t?: unknown; k?: unknown }
    if (typeof v.t !== 'string' || !v.t) return null
    return { text: v.t, tone: v.k === 'error' || v.k === 'info' ? v.k : 'ok' }
  } catch { return null }
}

/* ---------- Provider ---------- */
const MAX = 3
const defaultDuration = (tone: ToastTone, opts: ToastOptions) => opts.duration ?? (tone === 'error' ? 7000 : opts.action ? 6000 : 3200)

const toneClass: Record<ToastTone, string> = {
  ok: 'bg-brand text-on-brand',
  info: 'bg-brand text-on-brand',
  error: 'bg-[#d1242a] text-white',
}
const icon: Record<ToastTone, string> = {
  ok: 'M5 12.5l4.5 4.5L19 7.5',
  info: 'M12 8v.01M12 11.5V17',
  error: 'M12 7v6m0 3.5v.01',
}

/**
 * `placement` only changes where the stack sits: the storefront lifts it above the mobile bag bar, the admin keeps it low.
 */
export function ToastProvider({ children, placement = 'storefront' }: { children: ReactNode; placement?: 'storefront' | 'admin' }) {
  const [items, setItems] = useState<Item[]>([])
  const [paused, setPaused] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const seq = useRef(0)
  const pathname = usePathname()

  const dismiss = useCallback((id: number) => setItems(old => old.filter(i => i.id !== id)), [])
  const show = useCallback((msg: string, tone: ToastTone = 'ok', opts: ToastOptions = {}) => {
    if (!msg) return
    setItems(old => [...old.filter(i => !(i.msg === msg && i.tone === tone)), { id: ++seq.current, msg, tone, opts }].slice(-MAX))
  }, [])
  const api = useMemo(() => make(show), [show])

  // Flash messages: once on arrival, again after each client-side navigation, and when `flash()` is called on a page that stays put.
  useEffect(() => {
    const check = () => { const f = takeFlash(); if (f) show(f.text, f.tone) }
    check()
    window.addEventListener(FLASH_EVENT, check)
    return () => window.removeEventListener(FLASH_EVENT, check)
  }, [show])
  useEffect(() => {
    // `flash()` is normally followed by a navigation; the cookie is consumed once the new path is on screen.
    const f = takeFlash()
    if (f) show(f.text, f.tone)
  }, [pathname, show])

  useEffect(() => {
    const el = box.current
    if (!el) return
    try { if (items.length) el.showPopover?.(); else el.hidePopover?.() } catch { /* not supported or already in that state */ }
  }, [items.length])

  const last = items[items.length - 1]
  const assertive = last?.tone === 'error'
  const place = placement === 'admin' ? 'bottom-6' : 'bottom-24 xl:bottom-8'

  return <ToastCtx.Provider value={api}>{children}
    <div className="sr-only" role={assertive ? 'alert' : 'status'} aria-live={assertive ? 'assertive' : 'polite'} aria-atomic="true">{last?.msg}</div>
    {items.length > 0 && <div ref={box} popover="manual"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      className={`fixed inset-auto ${place} left-1/2 z-[300] m-0 flex w-[min(92vw,34rem)] -translate-x-1/2 flex-col items-center gap-2 overflow-visible border-0 bg-transparent p-0`}>
      {items.map(t => <ToastItem key={t.id} item={t} paused={paused} onClose={() => dismiss(t.id)} />)}
    </div>}
  </ToastCtx.Provider>
}

function ToastItem({ item, paused, onClose }: { item: Item; paused: boolean; onClose: () => void }) {
  const { msg, tone, opts } = item
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(onClose, defaultDuration(tone, opts))
    return () => clearTimeout(timer)
  }, [paused, tone, opts, onClose])
  return <div className={`pointer-events-auto flex max-w-full animate-[menu-in_.18s_ease-out] items-center gap-3 rounded-full py-2.5 pl-4 pr-2 text-sm shadow-2xl motion-reduce:animate-none ${toneClass[tone]}`}>
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><circle cx="12" cy="12" r="10" strokeWidth="1.5" opacity=".5" /><path d={icon[tone]} /></svg>
    <span className="min-w-0 flex-1 py-0.5 text-left">{msg}</span>
    {opts.action && <button type="button" onClick={() => { opts.action?.onClick(); onClose() }} className="shrink-0 rounded-full px-3 py-1.5 text-xs font-medium underline underline-offset-4 hover:bg-white/15">{opts.action.label}</button>}
    <button type="button" aria-label="Dismiss" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-white/15">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  </div>
}
