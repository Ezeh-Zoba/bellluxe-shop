'use client'

// Shared admin building blocks: toast, side sheet, confirm dialog, badge, form fields, tables, and the hook
// that runs server actions (pending state, error toast, router refresh).
import { useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { controlClass } from '@/components/ui'
import { type ActionResult } from '../../_lib/shared'

export { money } from '../../_lib/shared'

/** Reset the display font on text that should read as normal sentences. */
export const nm = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const

/* ---------- Toast ---------- */
// The toast now lives in src/components/toast.tsx and is shared with the storefront. Re-exported here so every
// admin screen keeps importing it from './ui'. The admin mounts it with placement="admin" (see admin-app.tsx).
import { ToastProvider as SharedToastProvider, useToast } from '@/components/toast'
export { useToast }
export function ToastProvider({ children }: { children: ReactNode }) {
  return <SharedToastProvider placement="admin">{children}</SharedToastProvider>
}

/* ---------- Running server actions ---------- */
/**
 * Calls a server action, tracks pending, shows an error toast when it fails without field errors, and refreshes the
 * server data on success. The action call itself is not wrapped in useTransition (the actions revalidate the storefront
 * themselves), but the refresh is, so `pending` stays true until the new data is on screen. Without that the button went back
 * to normal the moment the server answered and the page looked unsaved for as long as the refresh took.
 */

/* Count of actions in flight anywhere in the admin, so one slim bar at the top can show that something is saving. */
let busyCount = 0
const busyListeners = new Set<() => void>()
const bumpBusy = (by: number) => { busyCount += by; busyListeners.forEach(l => l()) }
export function useAdminBusy(): boolean {
  return useSyncExternalStore(l => { busyListeners.add(l); return () => { busyListeners.delete(l) } }, () => busyCount > 0, () => false)
}

/** An "Undo" button on the success toast: `call` is the inverse server action. */
export type UndoSpec = { call: () => Promise<ActionResult<object>>; /** Toast after a successful undo. */ message?: string; label?: string }

export function useAction() {
  const router = useRouter()
  const toast = useToast()
  const [calling, setCalling] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const pending = calling || refreshing
  useEffect(() => {
    if (!pending) return
    bumpBusy(1)
    return () => bumpBusy(-1)
  }, [pending])
  async function doUndo(u: UndoSpec) {
    try {
      const r = await u.call()
      if (r.ok) { toast(u.message ?? 'Change undone'); router.refresh() }
      else toast(r.error ?? 'Could not undo that change. Please try again.', 'error')
    } catch {
      toast('Could not undo that change. Check your connection and try again.', 'error')
    }
  }
  async function run<R extends ActionResult<object>>(call: () => Promise<R>, success?: string | ((r: Extract<R, { ok: true }>) => string), undo?: UndoSpec | ((r: Extract<R, { ok: true }>) => UndoSpec)): Promise<R | null> {
    setCalling(true)
    try {
      const r = await call()
      if (r.ok) {
        const ok = r as Extract<R, { ok: true }>
        const msg = typeof success === 'function' ? success(ok) : success
        const u = typeof undo === 'function' ? undo(ok) : undo
        if (msg) toast(msg, 'ok', u ? { action: { label: u.label ?? 'Undo', onClick: () => { void doUndo(u) } } } : undefined)
        startRefresh(() => router.refresh())
      } else if (r.error && !r.fieldErrors) toast(r.error, 'error')
      return r
    } catch {
      toast('Something went wrong. Check your connection and try again.', 'error')
      return null
    } finally {
      setCalling(false)
    }
  }
  return { run, pending }
}

/** A thin bar across the top of the admin while any save or update is in flight (including the refresh that follows it). */
export function AdminBusyBar() {
  const busy = useAdminBusy()
  if (!busy) return null
  return <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[250] h-[3px] animate-pulse bg-brand" />
}

/** Copies text and toasts the result; says so when the browser blocks clipboard access instead of failing silently. */
export function useCopy() {
  const toast = useToast()
  return (text: string, done: string) => {
    const w = navigator.clipboard?.writeText(text)
    if (!w) { toast('Could not copy. Your browser blocked clipboard access.', 'error'); return }
    w.then(() => toast(done), () => toast('Could not copy. Your browser blocked clipboard access.', 'error'))
  }
}

/* ---------- Badge ---------- */
// Tones are theme variables (see styles.css) so every pill keeps 4.5:1 text contrast in both the light and dark theme.
// Red is reserved for problems (sold out, refunded, expired); "Featured" and "Admin" are neutral ink outlines.
const OK = 'var(--ok)', WARN = 'var(--warn)', INFO = 'var(--info)', BAD = 'var(--danger)', MUTE = 'var(--muted)', INK = 'var(--ink)'
const PURPLE = 'color-mix(in srgb, var(--info) 55%, #7b3fe4)'
export const TONES: Record<string, string> = {
  Pending: WARN, Processing: INFO, Paid: OK, Shipped: PURPLE, 'Ready for pickup': OK, Collected: OK, Delivered: OK, Pickup: INFO, Cancelled: MUTE, Refunded: BAD,
  'In stock': OK, 'Low stock': WARN, 'Sold out': BAD, Untracked: MUTE, Archive: MUTE, Available: OK,
  Draft: MUTE, Sent: OK, Subscribed: OK, Unsubscribed: MUTE, New: INFO, Featured: INK,
  Active: OK, Redeemed: MUTE, Expired: BAD, Admin: INK, Customer: MUTE, Google: INFO, Email: MUTE,
  Mock: WARN, Live: OK, 'First-order offer': INFO, Newsletter: INFO, Referral: PURPLE, Manual: MUTE,
  Popup: PURPLE, Footer: INFO, Checkout: OK,
}
/** Tones that read as a label rather than a status: an outline in ink instead of a tinted fill. */
const OUTLINED = new Set(['Featured', 'Admin'])
export function Badge({ children }: { children: string }) {
  const c = TONES[children] ?? MUTE
  const outline = OUTLINED.has(children)
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${outline ? 'border border-current' : ''}`} style={{ color: c, background: outline ? 'transparent' : `color-mix(in srgb, ${c} 14%, transparent)` }}>{children === 'Featured' ? <span aria-hidden="true" className="text-[11px] leading-none">★</span> : <span aria-hidden="true" className="size-1.5 rounded-full" style={{ background: c }} />}{children}</span>
}

export function Avatar({ name }: { name: string }) {
  const initials = name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?'
  return <span aria-hidden="true" className="inline-grid size-9 shrink-0 place-items-center rounded-full bg-panel text-xs font-semibold">{initials}</span>
}

/* ---------- Dialogs ---------- */
export function Sheet({ title, subtitle, children, footer, onClose, wide }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; d?.showModal(); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { d?.close(); document.body.style.overflow = o } }, [])
  return <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === e.currentTarget) onClose() }}
    className={`fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full ${wide ? 'sm:max-w-[640px]' : 'sm:max-w-[480px]'} animate-[sheet-in_.25s_ease-out] overflow-hidden bg-paper p-0 text-ink backdrop:bg-black/50 sm:rounded-l-3xl`}>
    {/* overflow-hidden: the only thing that scrolls is the body below, never the dialog (a dialog scrolls by default, which dragged the header away and left blank space under the footer). */}
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-5"><div className="min-w-0"><h2 className="font-editorial text-2xl">{title}</h2>{subtitle && <p className="mt-1 truncate text-sm text-muted">{subtitle}</p>}</div>
        <button type="button" aria-label="Close" onClick={onClose} className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-panel"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="m5 5 14 14M19 5 5 19" /></svg></button></div>
      {/* relative: makes the body the containing block for absolutely positioned controls inside it (toggle checkboxes, sr-only inputs), so they are clipped and scrolled with it instead of stretching the dialog. min-h-0 lets it shrink below its content. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-6">{children}</div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
    </div>
  </dialog>
}

export function Confirm({ title, body, confirmLabel, danger, busy, onConfirm, onCancel }: { title: string; body: ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close() }, [])
  return <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); if (!busy) onCancel() }} onClick={e => { if (e.target === e.currentTarget && !busy) onCancel() }}
    className="fixed top-1/2 left-1/2 m-0 w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-paper p-6 text-ink shadow-2xl backdrop:bg-black/50">
    <h2 className="font-editorial text-2xl">{title}</h2><div className="mt-3 text-muted">{body}</div>
    <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={onCancel} disabled={busy} className={btn}>Cancel</button><button type="button" autoFocus disabled={busy} onClick={onConfirm} className={danger ? btnDanger : btnPrimary}>{busy ? 'Working…' : confirmLabel}</button></div>
  </dialog>
}

/* ---------- Buttons & fields ---------- */
export const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-5 text-sm transition-colors hover:bg-panel disabled:opacity-50'
export const btnPrimary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm text-on-brand transition-opacity hover:opacity-85 disabled:opacity-50'
export const btnDanger = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#d1242a] px-5 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-50'
export const btnSmall = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-line px-3.5 text-xs transition-colors hover:bg-panel disabled:opacity-50'
/** Same control as the storefront (see components/ui.ts): one height, radius, border and type everywhere. */
export const fieldClass = controlClass
export const searchClass = `${controlClass} rounded-full px-4 sm:w-64`
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  // content-start: when a taller neighbour stretches this label, the extra height goes below the field, not into the input.
  return <label className="grid content-start gap-1.5 text-sm font-semibold">{label}{children}
    {hint && !error && <span className="text-xs font-normal text-muted" style={nm}>{hint}</span>}
    {error && <span role="alert" className="text-xs font-normal text-[#d1242a]" style={nm}>{error}</span>}</label>
}
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-ink' : 'bg-line'}`}><span className={`absolute top-1 left-1 size-5 rounded-full bg-paper transition-transform ${on ? 'translate-x-5' : ''}`} /></button>
}
/** `accent` adds the brand-blue edge along the top that marks a main section (tables, overview panels). */
export function Card({ children, className = '', accent = false }: { children: ReactNode; className?: string; accent?: boolean }) {
  return <div className={`${accent ? 'relative ' : ''}rounded-3xl border border-line bg-paper ${className}`}>{accent && <span aria-hidden="true" className="pointer-events-none absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-brand" />}{children}</div>
}
/* ---------- Section cards (Settings, Markets) ---------- */
const GLYPHS = {
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  truck: <><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" /><circle cx="7.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  store: <><path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3M9.5 20v-5h5v5" /></>,
  tag: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.4" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" /></>,
  share: <><circle cx="6" cy="12" r="2.4" /><circle cx="18" cy="6" r="2.4" /><circle cx="18" cy="18" r="2.4" /><path d="M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8" /></>,
  plug: <><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z" /></>,
  grid: <><rect x="3" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" /></>,
  plus: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
  home: <><path d="M4 11l8-7 8 7M6 10v10h12V10" /><path d="M10 20v-5h4v5" /></>,
  box: <><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" /></>,
  bag: <><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>,
  layers: <><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></>,
  user: <><circle cx="12" cy="8" r="3.6" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></>,
  chat: <><path d="M4 5h16v11H9l-5 4z" /></>,
  look: <><path d="M12 6a2 2 0 1 1 2 2c-1 .4-2 1-2 2v1" /><path d="M12 11l9 6.5H3z" /></>,
  cog: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></>,
} satisfies Record<string, ReactNode>
export type GlyphName = keyof typeof GLYPHS

/** A small rounded tile with a line icon in the brand blue. Marks a section's purpose at a glance. */
export function IconTile({ name }: { name: GlyphName }) {
  return <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{GLYPHS[name]}</svg>
  </span>
}

/** On / off (or any short state) as a pill with a dot, so the state reads without opening the section. */
export function StateChip({ tone = 'off', children }: { tone?: 'on' | 'off' | 'warn'; children: ReactNode }) {
  const c = tone === 'on' ? 'var(--ok)' : tone === 'warn' ? 'var(--warn)' : 'var(--muted)'
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap" style={{ ...nm, color: c, background: `color-mix(in srgb, ${c} 13%, transparent)` }}>
    <span aria-hidden="true" className="size-1.5 rounded-full" style={{ background: c }} />{children}
  </span>
}

/** Icon tile, title, optional status and description, with room on the right for actions. */
export function SectionHeading({ icon, title, desc, status, children }: { icon: GlyphName; title: string; desc?: ReactNode; status?: ReactNode; children?: ReactNode }) {
  return <div className="flex flex-wrap items-start gap-4">
    <IconTile name={icon} />
    <div className="min-w-0 flex-1 basis-64">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h2 className="font-editorial text-2xl leading-tight">{title}</h2>{status}</div>
      {desc && <p className="mt-1 max-w-2xl text-sm text-muted" style={nm}>{desc}</p>}
    </div>
    {children}
  </div>
}

/** The card used by the newer admin screens: a brand-blue edge along the top, then the heading, then the content. */
export function SectionCard({ icon, title, desc, status, children }: { icon: GlyphName; title: string; desc?: ReactNode; status?: ReactNode; children: ReactNode }) {
  return <section className="relative overflow-hidden rounded-3xl border border-line bg-paper p-5 shadow-sm sm:p-7">
    <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-brand" />
    <SectionHeading icon={icon} title={title} desc={desc} status={status} />
    <div className="mt-6 grid gap-5 border-t border-line pt-6">{children}</div>
  </section>
}

/** A row of at-a-glance facts at the top of a page. */
export function SummaryStrip({ items }: { items: { label: string; value: string; tone?: 'on' | 'off' | 'warn' }[] }) {
  return <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
    {items.map(i => <div key={i.label} className="min-w-0 rounded-2xl border border-line bg-paper px-4 py-3">
      <dt className="text-xs uppercase tracking-wider text-muted">{i.label}</dt>
      <dd className="mt-1 flex items-center gap-2 truncate text-base font-semibold" style={nm}>
        {i.tone && <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: i.tone === 'on' ? 'var(--ok)' : i.tone === 'warn' ? 'var(--warn)' : 'var(--muted)' }} />}{i.value}
      </dd>
    </div>)}
  </dl>
}

/** Filter tabs: one scrollable segmented row (never wraps), the active one raised, counts in small pills. */
export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; n: string; count?: number }[]; onChange: (v: T) => void; label: string }) {
  const scroller = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  // Which sides still have tabs hidden off-screen: those sides get a fade so the row visibly continues.
  const [edge, setEdge] = useState({ l: false, r: false })
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const measure = () => {
      const l = el.scrollLeft > 4, r = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
      setEdge(e => (e.l === l && e.r === r ? e : { l, r }))
    }
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => { el.removeEventListener('scroll', measure); ro.disconnect() }
  }, [options.length])
  // Bring the active tab into view (centred) when the page opens on a deep-linked tab and whenever it changes.
  useEffect(() => {
    const el = scroller.current
    const b = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!el || !b || el.scrollWidth <= el.clientWidth) { mounted.current = true; return }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: Math.max(0, b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2), behavior: mounted.current && !reduce ? 'smooth' : 'auto' })
    mounted.current = true
  }, [value])
  const fade = 'transparent, #000 28px'
  const mask = edge.l && edge.r ? `linear-gradient(to right, ${fade}, #000 calc(100% - 28px), transparent)` : edge.l ? `linear-gradient(to right, ${fade})` : edge.r ? `linear-gradient(to left, ${fade})` : undefined
  return <div ref={scroller} role="group" aria-label={label} style={{ maskImage: mask, WebkitMaskImage: mask }} className="relative -mx-1 max-w-full snap-x overflow-x-auto px-1 py-0.5 [scrollbar-width:none]">
    <div className="inline-flex min-w-max gap-1 rounded-full bg-panel p-1">{options.map(o => {
      const on = value === o.v
      return <button key={o.v} type="button" aria-pressed={on} onClick={() => onChange(o.v)} style={nm}
        className={`inline-flex min-h-10 snap-center items-center gap-2 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors sm:min-h-9 ${on ? 'bg-paper font-semibold text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'}`}>
        {o.n}{o.count !== undefined && <span className={`min-w-5 rounded-full px-1.5 text-center text-xs leading-5 ${on ? 'bg-brand text-on-brand' : 'bg-line/70 text-muted'}`}>{o.count}</span>}
      </button>
    })}</div>
  </div>
}

/* ---------- Dropdown (replaces the browser's native <select>) ---------- */
export type SelectOption<T extends string> = { v: T; n: string; hint?: string; group?: string }
const Chevron = ({ open }: { open: boolean }) => <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
/**
 * A styled listbox dropdown. Keyboard: Enter, Space or the arrow keys open it; arrows, Home and End move; typing jumps to
 * a matching option; Enter or Space picks; Esc closes. The list is portaled and fixed-positioned so tables and side
 * sheets never clip it, and it flips upward near the bottom of the screen.
 * `compact` is the pill style used in toolbars (optionally with a muted `prefix` such as "Sort"); the default fills a form field.
 */
export function Select<T extends string>({ value, onChange, options, label, prefix, placeholder = 'Choose…', compact, invalid, disabled }: {
  value: T; onChange: (v: T) => void; options: SelectOption<T>[]; label: string; prefix?: string; placeholder?: string; compact?: boolean; invalid?: boolean; disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState({ left: 0, width: 200, top: 0, bottom: 0, up: false, maxH: 280 })
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const typed = useRef({ s: '', t: 0 })
  const uid = useId()
  const selected = options.findIndex(o => o.v === value)

  function show() {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const need = Math.min(options.length * 42 + 14, 288)
    const below = innerHeight - r.bottom - 10
    const up = below < need && r.top > below
    const width = Math.max(r.width, 208)
    setPos({ left: Math.max(8, Math.min(r.left, innerWidth - width - 8)), width, top: r.bottom + 6, bottom: innerHeight - r.top + 6, up, maxH: Math.max(160, Math.min(288, (up ? r.top : below) - 8)) })
    setActive(selected >= 0 ? selected : 0)
    setOpen(true)
  }
  const close = (refocus = false) => { setOpen(false); if (refocus) btn.current?.focus() }
  const pick = (i: number) => { const o = options[i]; if (o) { onChange(o.v); close(true) } }

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { const t = e.target as Node; if (!list.current?.contains(t) && !btn.current?.contains(t)) setOpen(false) }
    const away = (e: Event) => { if (!list.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('resize', away)
    window.addEventListener('scroll', away, true)
    list.current?.focus()
    return () => { document.removeEventListener('pointerdown', onDown); window.removeEventListener('resize', away); window.removeEventListener('scroll', away, true) }
  }, [open])
  useEffect(() => { if (open) document.getElementById(`${uid}-${active}`)?.scrollIntoView({ block: 'nearest' }) }, [open, active, uid])

  function onKey(e: React.KeyboardEvent) {
    const n = options.length
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => (i + 1) % n) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => (i - 1 + n) % n) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(n - 1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true) }
    else if (e.key === 'Tab') close()
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const now = Date.now()
      typed.current.s = (now - typed.current.t > 700 ? '' : typed.current.s) + e.key.toLowerCase()
      typed.current.t = now
      const hit = options.findIndex(o => o.n.toLowerCase().startsWith(typed.current.s))
      if (hit >= 0) setActive(hit)
    }
  }

  const host = typeof document === 'undefined' ? null : (btn.current?.closest('dialog') ?? document.body)
  const current = selected >= 0 ? options[selected] : undefined
  return <>
    <button ref={btn} type="button" disabled={disabled} aria-label={`${label}: ${current?.n ?? placeholder}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? uid : undefined} aria-invalid={invalid || undefined}
      onClick={() => (open ? close() : show())} onKeyDown={e => { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) { e.preventDefault(); show() } }} style={nm}
      className={`flex w-full min-h-11 items-center justify-between gap-2 border bg-paper text-left text-[16px] leading-6 text-ink transition-colors hover:bg-panel disabled:opacity-50 aria-invalid:border-[#d1242a] aria-invalid:ring-1 aria-invalid:ring-[#d1242a] ${open ? 'border-ink' : 'border-line'} ${compact ? 'rounded-full px-4' : 'rounded-xl px-3.5'}`}>
      <span className="min-w-0 truncate">{prefix && <span className="text-muted max-sm:hidden">{prefix}: </span>}<span className={current ? '' : 'text-muted'}>{current?.n ?? placeholder}</span></span>
      <Chevron open={open} />
    </button>
    {open && host && createPortal(
      <div ref={list} id={uid} role="listbox" tabIndex={-1} aria-label={label} aria-activedescendant={`${uid}-${active}`} onKeyDown={onKey}
        style={{ position: 'fixed', left: pos.left, width: pos.width, maxHeight: pos.maxH, ...(pos.up ? { bottom: pos.bottom } : { top: pos.top }), ...nm }}
        className="z-[200] animate-[menu-in_.14s_ease-out] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-paper p-1.5 text-ink shadow-2xl outline-none">
        {options.map((o, i) => {
          const on = i === selected
          const heading = o.group && o.group !== options[i - 1]?.group
          return <div key={o.v} role="presentation">
            {heading && <p role="presentation" className={`px-3 pb-1 text-xs uppercase tracking-wider text-muted ${i > 0 ? 'mt-1.5 border-t border-line pt-2.5' : 'pt-1'}`}>{o.group}</p>}
            <div id={`${uid}-${i}`} role="option" aria-selected={on} onPointerEnter={() => setActive(i)} onClick={() => pick(i)} style={nm}
              className={`flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-1.5 text-sm transition-colors ${i === active ? 'bg-brand-soft text-brand-ink shadow-[inset_3px_0_0_var(--brand-ink)]' : ''} ${on ? 'font-semibold' : ''}`}>
              <span className="min-w-0"><span className="block truncate">{o.n}</span>{o.hint && <span className="block truncate text-xs font-normal text-muted">{o.hint}</span>}</span>
              {on && <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="m5 12 5 5 9-10" /></svg>}
            </div>
          </div>
        })}
      </div>, host)}
  </>
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return <div className="grid place-items-center gap-1 px-6 py-14 text-center"><p className="font-editorial text-xl">{title}</p><p className="max-w-md text-sm text-muted">{body}</p>{action && <div className="mt-3">{action}</div>}</div>
}
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error' | 'ok'; children: ReactNode }) {
  const c = tone === 'error' ? '#d1242a' : tone === 'ok' ? '#2f855a' : '#2b6cb0'
  return <div role={tone === 'error' ? 'alert' : 'note'} className="rounded-xl border px-4 py-3 text-sm" style={{ ...nm, color: c, borderColor: `color-mix(in srgb, ${c} 35%, transparent)`, background: `color-mix(in srgb, ${c} 8%, transparent)` }}>{children}</div>
}
export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <div className="relative w-full">
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
    <input type="search" aria-label={label} placeholder={`${label}…`} value={value} onChange={e => onChange(e.target.value)} style={nm}
      className={`${controlClass} rounded-full pr-10 pl-10 [&::-webkit-search-cancel-button]:hidden`} />
    {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-panel hover:text-ink"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg></button>}
  </div>
}

/**
 * The strip above every list: filter tabs on top, then search with any dropdowns and buttons beside it.
 * On phones the tabs scroll sideways, search takes a full row, and the dropdowns share the next row.
 */
export function Toolbar({ tabs, search, children, actions }: { tabs?: ReactNode; search?: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return <div className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-3">
    {tabs && <div className="min-w-0">{tabs}</div>}
    <div className="flex flex-wrap items-center gap-2">
      {search && <div className="basis-full sm:max-w-sm sm:min-w-64 sm:flex-1 sm:basis-auto">{search}</div>}
      {children && <div className="flex min-w-0 gap-2 max-sm:w-full max-sm:[&>*]:min-w-0 max-sm:[&>*]:flex-1">{children}</div>}
      {actions && <div className="ml-auto flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1">{actions}</div>}
    </div>
  </div>
}
/** "Showing 12 of 48", with a Clear filters link once anything is narrowing the list. */
export function FilterSummary({ shown, total, active, onClear }: { shown: number; total: number; active: boolean; onClear: () => void }) {
  return <p className="-mt-1 mb-3 flex items-center justify-between gap-3 text-sm text-muted" style={nm} aria-live="polite">
    <span>Showing {shown} of {total}</span>
    {active && <button type="button" onClick={onClear} className="underline underline-offset-4 hover:text-ink">Clear filters</button>}
  </p>
}

/* ---------- Layout pieces ---------- */
/** The icon each admin page shows beside its title, found from the title so every page gets one. */
const PAGE_ICON: Record<string, GlyphName> = { Products: 'box', Orders: 'bag', Inventory: 'layers', Customers: 'user', Messages: 'chat', Collections: 'grid', Looks: 'look', Markets: 'globe', Newsletter: 'mail', Settings: 'cog', Subscribers: 'user', 'Discount codes': 'tag' }

export function PageHead({ title, sub, icon, children }: { title: string; sub?: string; icon?: GlyphName; children?: ReactNode }) {
  const glyph = icon ?? PAGE_ICON[title]
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div className="flex min-w-0 items-center gap-4">{glyph && <span className="max-sm:hidden"><IconTile name={glyph} /></span>}<div className="min-w-0"><h1 className="font-editorial text-3xl leading-none sm:text-5xl">{title}</h1>{sub && <p className="mt-2 text-muted">{sub}</p>}</div></div><div className="flex flex-wrap gap-2">{children}</div></div>
}
export function Thumb({ src, alt = '' }: { src?: string; alt?: string }) {
  return <span className="cutout relative block size-12 shrink-0 overflow-hidden rounded-xl bg-[#eeece6]">{src && <img src={src} alt={alt} className="size-full object-contain" />}</span>
}
/** `compact` is for tiles that sit four across, where a long amount such as ₦120,250 must still fit. */
export function Stat({ label, value, hint, compact, short }: { label: string; value: string; hint?: string; compact?: boolean; short?: string }) {
  // `short` is a one-word label for phones; when given, the tile also drops its hint and padding there so three fit on a row.
  return <Card className={short ? 'min-w-0 p-3 sm:p-5' : compact ? 'min-w-0 p-4 sm:p-5' : 'min-w-0 p-5'}>
    <p className={`text-xs uppercase text-muted ${short ? 'tracking-normal sm:tracking-wider' : 'tracking-wider'}`}>{short ? <><span className="sm:hidden">{short}</span><span className="max-sm:hidden">{label}</span></> : label}</p>
    <p className={`mt-2 font-editorial ${compact ? 'text-2xl sm:text-[1.7rem]' : short ? 'text-2xl sm:text-4xl' : 'text-3xl sm:text-4xl'}`}>{value}</p>{hint && <p className={`mt-1 text-sm text-muted ${short ? 'max-sm:hidden' : ''}`} style={nm}>{hint}</p>}</Card>
}
/**
 * A table on wide screens; on phones every row becomes a small card (the first cell is its title, the rest are
 * labelled pairs, and a trailing action cell sits in the corner). `grow` is the one column that takes the spare width
 * and truncates its content; give it `truncate` / `min-w-0` content.
 */
export function DataTable({ head, rows, empty, minWidth = 600, grow = 0 }: { head: string[]; rows: { key: string; cells: ReactNode[]; mobile?: ReactNode; className?: string }[]; empty?: ReactNode; minWidth?: number; grow?: number }) {
  const hasActions = head.length > 0 && head[head.length - 1] === ''
  // A row may bring its own dense `mobile` layout; then phones get a plain list of those and the table is desktop only.
  const custom = rows.some(r => r.mobile)
  return <Card accent className="overflow-hidden">{rows.length === 0 ? (empty ?? <Empty title="Nothing here yet" body="No results match your filters." />) : <>
    {custom && <ul className="divide-y divide-line sm:hidden">{rows.map(r => <li key={r.key} className={r.className}>{r.mobile}</li>)}</ul>}
    <div className={`overflow-x-auto ${custom ? 'max-sm:hidden' : ''}`}><table className="w-full text-left text-sm max-sm:block sm:min-w-[var(--table-min)]" style={{ '--table-min': `${minWidth}px` } as CSSProperties}>
      <thead className="max-sm:sr-only"><tr className="border-b border-line bg-panel/60 text-xs uppercase tracking-wider text-muted">{head.map(h => <th key={h || 'actions'} scope="col" className="px-3.5 py-3 font-normal whitespace-nowrap">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
      <tbody className="divide-y divide-line max-sm:block">{rows.map(r => <tr key={r.key} className={`transition-colors hover:bg-panel/60 ${r.className ?? ''} max-sm:relative max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-4 max-sm:gap-y-3 max-sm:p-4`}>{r.cells.map((c, j) => {
        const isActions = hasActions && j === head.length - 1
        const label = j > 0 && !isActions ? head[j] : ''
        return <td key={j} data-label={label || undefined} className={[
          'px-3.5 py-3.5 align-middle',
          j === grow ? `w-full max-w-0 max-sm:w-auto max-sm:max-w-none ${j > 0 ? 'max-sm:col-span-2' : ''}` : '',
          isActions ? 'w-14 px-2 text-right max-sm:absolute max-sm:top-3 max-sm:right-2 max-sm:w-auto max-sm:p-0' : 'max-sm:block max-sm:min-w-0 max-sm:p-0',
          j === 0 ? `max-sm:col-span-2 ${hasActions ? 'max-sm:pr-10' : ''}` : '',
          label ? 'max-sm:before:mb-1 max-sm:before:block max-sm:before:text-xs max-sm:before:uppercase max-sm:before:tracking-wider max-sm:before:text-muted max-sm:before:content-[attr(data-label)]' : '',
        ].filter(Boolean).join(' ')}>{c}</td>
      })}</tr>)}</tbody></table></div></>}</Card>
}
/** Label and value pairs in a bordered block (used in the order and customer drawers). */
export function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-line p-4 text-sm"><h3 className="text-xs font-normal uppercase tracking-wider text-muted">{title}</h3><div className="mt-2 grid gap-1">{children}</div></section>
}
export function Row({ k, children }: { k: string; children: ReactNode }) {
  return <div className="flex items-start justify-between gap-4"><span className="text-muted" style={nm}>{k}</span><span className="min-w-0 text-right break-words" style={nm}>{children}</span></div>
}
