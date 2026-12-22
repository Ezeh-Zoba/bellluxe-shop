'use client'

// Shared admin building blocks: toast, side sheet, confirm dialog, badge, form fields, tables, and the hook
// that runs server actions (pending state, error toast, router refresh).
import { useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { type ActionResult } from '../../_lib/shared'

export { money } from '../../_lib/shared'

/** Reset the display font on text that should read as normal sentences. */
export const nm = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const

/* ---------- Toast ---------- */
// The toast is a manual popover, which renders in the browser's top layer. That keeps it visible above an
// open side sheet or dialog, which a plain fixed element could never be.
type Tone = 'ok' | 'error'
const ToastCtx = createContext<(msg: string, tone?: Tone) => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; tone: Tone; n: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const show = (msg: string, tone: Tone = 'ok') => {
    if (timer.current) clearTimeout(timer.current)
    setT({ msg, tone, n: Date.now() })
    timer.current = setTimeout(() => setT(null), tone === 'error' ? 7000 : 3200)
  }
  useEffect(() => { try { box.current?.showPopover?.() } catch { /* not supported or already open */ } }, [t])
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  return <ToastCtx.Provider value={show}>{children}
    <div className="sr-only" role={t?.tone === 'error' ? 'alert' : 'status'} aria-live={t?.tone === 'error' ? 'assertive' : 'polite'}>{t?.msg}</div>
    {t && <div key={t.n} ref={box} popover="manual" aria-hidden="true"
      className={`pointer-events-none fixed inset-auto bottom-6 left-1/2 z-[300] m-0 max-w-[min(92vw,34rem)] -translate-x-1/2 animate-[menu-in_.18s_ease-out] overflow-visible rounded-full border-0 px-5 py-3 text-center text-sm shadow-2xl ${t.tone === 'error' ? 'bg-[#d1242a] text-white' : 'bg-ink text-paper'}`}>{t.msg}</div>}
  </ToastCtx.Provider>
}

/* ---------- Running server actions ---------- */
/**
 * Calls a server action, tracks pending, shows an error toast when it fails without field errors, and refreshes the
 * server data on success. Deliberately not wrapped in useTransition: the actions revalidate the storefront themselves.
 */
export function useAction() {
  const router = useRouter()
  const toast = useToast()
  const [pending, setPending] = useState(false)
  async function run<R extends ActionResult<object>>(call: () => Promise<R>, success?: string | ((r: Extract<R, { ok: true }>) => string)): Promise<R | null> {
    setPending(true)
    try {
      const r = await call()
      if (r.ok) {
        const msg = typeof success === 'function' ? success(r as Extract<R, { ok: true }>) : success
        if (msg) toast(msg)
        router.refresh()
      } else if (r.error && !r.fieldErrors) toast(r.error, 'error')
      return r
    } catch {
      toast('Something went wrong. Check your connection and try again.', 'error')
      return null
    } finally {
      setPending(false)
    }
  }
  return { run, pending }
}

/* ---------- Badge ---------- */
export const TONES: Record<string, string> = {
  Pending: '#b7791f', Processing: '#2b6cb0', Paid: '#2f855a', Shipped: '#6b46c1', Delivered: '#2f855a', Cancelled: '#718096', Refunded: '#c53030',
  'In stock': '#2f855a', 'Low stock': '#b7791f', 'Sold out': '#c53030', Untracked: '#718096', Archive: '#718096', Available: '#2f855a',
  Draft: '#718096', Sent: '#2f855a', Subscribed: '#2f855a', Unsubscribed: '#718096', New: '#2b6cb0', Featured: '#d1242a',
  Active: '#2f855a', Redeemed: '#718096', Expired: '#c53030', Admin: '#d1242a', Customer: '#718096', Google: '#2b6cb0', Email: '#718096',
  Mock: '#b7791f', Live: '#2f855a', 'First-order offer': '#2b6cb0', Newsletter: '#2b6cb0', Referral: '#6b46c1', Manual: '#718096',
  Popup: '#6b46c1', Footer: '#2b6cb0', Checkout: '#2f855a',
}
export function Badge({ children }: { children: string }) {
  const c = TONES[children] ?? '#718096'
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap" style={{ color: c, background: `color-mix(in srgb, ${c} 14%, transparent)` }}><span aria-hidden="true" className="size-1.5 rounded-full" style={{ background: c }} />{children}</span>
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
    className={`fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full ${wide ? 'sm:max-w-[640px]' : 'sm:max-w-[480px]'} animate-[sheet-in_.25s_ease-out] bg-paper p-0 text-ink backdrop:bg-black/50 sm:rounded-l-3xl`}>
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-5"><div className="min-w-0"><h2 className="font-editorial text-2xl">{title}</h2>{subtitle && <p className="mt-1 truncate text-sm text-muted">{subtitle}</p>}</div>
        <button type="button" aria-label="Close" onClick={onClose} className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-panel"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="m5 5 14 14M19 5 5 19" /></svg></button></div>
      <div className="flex-1 overflow-y-auto px-6 py-6">{children}</div>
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
export const btnPrimary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm text-paper transition-opacity hover:opacity-85 disabled:opacity-50'
export const btnDanger = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#d1242a] px-5 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-50'
export const btnSmall = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-line px-3.5 text-xs transition-colors hover:bg-panel disabled:opacity-50'
export const fieldClass = 'min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted/70 aria-invalid:border-[#d1242a] aria-invalid:ring-1 aria-invalid:ring-[#d1242a]'
export const searchClass = 'min-h-10 w-full rounded-full border border-line bg-paper px-4 text-sm sm:w-64'
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  // content-start: when a taller neighbour stretches this label, the extra height goes below the field, not into the input.
  return <label className="grid content-start gap-1.5 text-sm font-semibold">{label}{children}
    {hint && !error && <span className="text-xs font-normal text-muted" style={nm}>{hint}</span>}
    {error && <span role="alert" className="text-xs font-normal text-[#d1242a]" style={nm}>{error}</span>}</label>
}
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-ink' : 'bg-line'}`}><span className={`absolute top-1 left-1 size-5 rounded-full bg-paper transition-transform ${on ? 'translate-x-5' : ''}`} /></button>
}
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl border border-line bg-paper ${className}`}>{children}</div>
}
export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; n: string; count?: number }[]; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{options.map(o => <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)} className={`min-h-10 rounded-full border px-4 text-sm transition-colors ${value === o.v ? 'border-ink bg-ink text-paper' : 'border-line hover:bg-panel'}`}>{o.n}{o.count !== undefined && <span className="ml-2 opacity-60">{o.count}</span>}</button>)}</div>
}
export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return <div className="grid place-items-center gap-1 px-6 py-14 text-center"><p className="font-editorial text-xl">{title}</p><p className="max-w-md text-sm text-muted">{body}</p>{action && <div className="mt-3">{action}</div>}</div>
}
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error' | 'ok'; children: ReactNode }) {
  const c = tone === 'error' ? '#d1242a' : tone === 'ok' ? '#2f855a' : '#2b6cb0'
  return <div role={tone === 'error' ? 'alert' : 'note'} className="rounded-xl border px-4 py-3 text-sm" style={{ ...nm, color: c, borderColor: `color-mix(in srgb, ${c} 35%, transparent)`, background: `color-mix(in srgb, ${c} 8%, transparent)` }}>{children}</div>
}
export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <input type="search" aria-label={label} placeholder={`${label}…`} value={value} onChange={e => onChange(e.target.value)} className={searchClass} />
}

/* ---------- Layout pieces ---------- */
export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="font-editorial text-4xl leading-none sm:text-5xl">{title}</h1>{sub && <p className="mt-2 text-muted">{sub}</p>}</div><div className="flex flex-wrap gap-2">{children}</div></div>
}
export function Thumb({ src, alt = '' }: { src?: string; alt?: string }) {
  return <span className="cutout relative block size-12 shrink-0 overflow-hidden rounded-xl bg-[#eeece6]">{src && <img src={src} alt={alt} className="size-full object-contain" />}</span>
}
/** `compact` is for tiles that sit four across, where a long amount such as ₦120,250 must still fit. */
export function Stat({ label, value, hint, compact }: { label: string; value: string; hint?: string; compact?: boolean }) {
  return <Card className={compact ? 'min-w-0 p-4 sm:p-5' : 'min-w-0 p-5'}><p className="text-xs uppercase tracking-wider text-muted">{label}</p>
    <p className={`mt-2 font-editorial ${compact ? 'text-2xl sm:text-[1.7rem]' : 'text-3xl sm:text-4xl'}`}>{value}</p>{hint && <p className="mt-1 text-sm text-muted" style={nm}>{hint}</p>}</Card>
}
/**
 * A table on wide screens; on phones every row becomes a small card (the first cell is its title, the rest are
 * labelled pairs, and a trailing action cell sits in the corner). `grow` is the one column that takes the spare width
 * and truncates its content; give it `truncate` / `min-w-0` content.
 */
export function DataTable({ head, rows, empty, minWidth = 600, grow = 0 }: { head: string[]; rows: { key: string; cells: ReactNode[] }[]; empty?: ReactNode; minWidth?: number; grow?: number }) {
  const hasActions = head.length > 0 && head[head.length - 1] === ''
  return <Card className="overflow-hidden">{rows.length === 0 ? (empty ?? <Empty title="Nothing here yet" body="No results match your filters." />) :
    <div className="overflow-x-auto"><table className="w-full text-left text-sm max-sm:block sm:min-w-[var(--table-min)]" style={{ '--table-min': `${minWidth}px` } as CSSProperties}>
      <thead className="max-sm:sr-only"><tr className="border-b border-line bg-panel/60 text-[11px] uppercase tracking-wider text-muted">{head.map(h => <th key={h || 'actions'} scope="col" className="px-3.5 py-3 font-normal">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
      <tbody className="divide-y divide-line max-sm:block">{rows.map(r => <tr key={r.key} className="transition-colors hover:bg-panel/60 max-sm:relative max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-4 max-sm:gap-y-3 max-sm:p-4">{r.cells.map((c, j) => {
        const isActions = hasActions && j === head.length - 1
        const label = j > 0 && !isActions ? head[j] : ''
        return <td key={j} data-label={label || undefined} className={[
          'px-3.5 py-3.5 align-middle',
          j === grow ? `w-full max-w-0 max-sm:w-auto max-sm:max-w-none ${j > 0 ? 'max-sm:col-span-2' : ''}` : '',
          isActions ? 'w-14 px-2 text-right max-sm:absolute max-sm:top-3 max-sm:right-2 max-sm:w-auto max-sm:p-0' : 'max-sm:block max-sm:min-w-0 max-sm:p-0',
          j === 0 ? `max-sm:col-span-2 ${hasActions ? 'max-sm:pr-10' : ''}` : '',
          label ? 'max-sm:before:mb-1 max-sm:before:block max-sm:before:text-[11px] max-sm:before:uppercase max-sm:before:tracking-wider max-sm:before:text-muted max-sm:before:content-[attr(data-label)]' : '',
        ].filter(Boolean).join(' ')}>{c}</td>
      })}</tr>)}</tbody></table></div>}</Card>
}
/** Label and value pairs in a bordered block (used in the order and customer drawers). */
export function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-line p-4 text-sm"><h3 className="text-xs font-normal uppercase tracking-wider text-muted">{title}</h3><div className="mt-2 grid gap-1">{children}</div></section>
}
export function Row({ k, children }: { k: string; children: ReactNode }) {
  return <div className="flex items-start justify-between gap-4"><span className="text-muted" style={nm}>{k}</span><span className="min-w-0 text-right break-words" style={nm}>{children}</span></div>
}
