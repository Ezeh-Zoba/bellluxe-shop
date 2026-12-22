'use client'

// Buying-confidence helpers for the product page. The most-picked size and delivery dates are SAMPLE
// figures; Notify me is real (POST /api/stock-alerts).
import Link from 'next/link'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { money } from '@/components/money'
import type { StoreSettings } from '@/lib/types'
import { reviewStats } from './reviews-page'

const plain = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const

export function RatingLine({ slug }: { slug: string }) {
  const { average, count } = reviewStats(slug)
  if (!count) return <Link href="/reviews" className="mt-2 inline-block text-sm text-muted underline underline-offset-4" style={plain}>No reviews yet</Link>
  return <Link href="/reviews" aria-label={`Rated ${average.toFixed(1)} out of 5 from ${count} reviews`} className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm" style={plain}>
    <span aria-hidden="true" className="relative inline-block text-base leading-none tracking-[.1em] text-line">★★★★★<span className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap text-ink" style={{ width: `${(average / 5) * 100}%` }}>★★★★★</span></span>
    <span className="font-semibold">{average.toFixed(1)}</span><span className="text-muted underline underline-offset-4">({count} review{count === 1 ? '' : 's'})</span>
  </Link>
}

export function SizeHelp({ sizes }: { sizes: string[] }) {
  const pick = sizes.includes('M') ? 'M' : sizes[Math.floor((sizes.length - 1) / 2)]
  return <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm" style={plain}>
    {sizes.length > 1 ? <p className="text-muted">Most people pick <b className="text-ink">{pick}</b> <span className="text-xs">(sample)</span></p> : <span />}
    <Link href="/size-guide" className="inline-flex min-h-11 items-center gap-1.5 underline underline-offset-4"><svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 15 15 3l6 6L9 21z M8 10l2 2 M11 7l2 2 M5 13l2 2" /></svg>Find my size</Link>
  </div>
}

export function StockHint({ stock }: { stock?: number | null }) {
  if (stock == null || stock <= 0 || stock > 5) return null
  return <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-panel px-3 py-1.5 text-sm font-semibold" style={plain}><span aria-hidden="true" className="size-2 rounded-full bg-[#c2410c]" />Only {stock} left</p>
}

const EMAIL_KEY = 'belluxe-notify-email'

/** Back-in-stock sign-up: POST /api/stock-alerts. We email once when the piece has stock again. */
export function NotifyMe({ slug, name, color, size, compact = false }: { slug: string; name: string; color?: string; size?: string; compact?: boolean }) {
  const fieldId = useId()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<'idle' | 'sending' | 'sent'>('idle')
  useEffect(() => { try { const saved = localStorage.getItem(EMAIL_KEY); if (saved) setEmail(saved) } catch { /* storage unavailable */ } }, [])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const value = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) { setError('Enter a valid email address.'); return }
    setError(''); setPhase('sending')
    try {
      const res = await fetch('/api/stock-alerts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: value, slug, ...(color ? { color } : {}), ...(size ? { size } : {}) }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: unknown } | null
      if (data?.ok === true) {
        try { localStorage.setItem(EMAIL_KEY, value) } catch { /* ignore */ }
        setPhase('sent')
        return
      }
      setError(res.status === 429 ? 'Too many requests. Please try again in a few minutes.' : typeof data?.error === 'string' && data.error ? data.error : 'We could not save your alert. Please try again.')
    } catch {
      setError('Network problem. Check your connection and try again.')
    }
    setPhase('idle')
  }
  return <div className={compact ? 'mt-3' : 'mt-5 rounded-3xl border border-line p-4'} style={plain}>
    <p className={compact ? 'text-xs font-semibold' : 'font-semibold'}>Notify me when it&rsquo;s back</p>
    {phase === 'sent' ? <p role="status" className="mt-2 text-sm text-muted">Done. We&rsquo;ll email <b className="break-all text-ink">{email.trim()}</b> as soon as {name} is back in stock.</p>
      : <form onSubmit={submit} noValidate className={`mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 ${compact ? '' : 'sm:grid-cols-[minmax(0,1fr)_auto]'}`}>
        <label className="sr-only" htmlFor={fieldId}>Email address</label>
        <input id={fieldId} type="email" inputMode="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); if (error) setError('') }} placeholder="you@example.com" aria-invalid={Boolean(error)} aria-describedby={error ? `${fieldId}-e` : undefined} className="min-h-11 min-w-0 rounded-full border border-line bg-transparent px-4 text-sm" />
        <button type="submit" disabled={phase === 'sending'} className="font-display min-h-11 rounded-full bg-ink px-5 text-xs uppercase tracking-wider text-paper disabled:opacity-50">{phase === 'sending' ? 'Saving…' : 'Notify me'}</button>
        {error && <p id={`${fieldId}-e`} role="alert" className={`text-sm text-[#b91c1c] ${compact ? '' : 'sm:col-span-2'}`}>{error}</p>}
      </form>}
  </div>
}

function addBusinessDays(from: Date, n: number) {
  const d = new Date(from)
  while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n-- }
  return d
}

export function DeliveryInfo({ price, settings }: { price: number; settings: StoreSettings }) {
  const [range, setRange] = useState('')
  useEffect(() => {
    const f = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    const now = new Date()
    setRange(`${f(addBusinessDays(now, 3))} to ${f(addBusinessDays(now, 5))}`)
  }, [])
  const hasFree = settings.freeShippingThreshold > 0
  const free = hasFree && price >= settings.freeShippingThreshold
  return <ul className="mt-4 grid gap-2 text-sm" style={plain}>
    <li className="flex gap-3"><Ico d="M3 7h11v9H3z M14 10h4l3 3v3h-7 M7 19a1.5 1.5 0 1 0 0-.01 M17 19a1.5 1.5 0 1 0 0-.01" /><span><b>{free ? 'Free standard shipping' : `Shipping ${money(settings.shippingLagos)} in Lagos, ${money(settings.shippingNigeria)} elsewhere in Nigeria`}</b> <span className="text-muted">· arrives {range || 'in 3 to 5 business days'} (sample estimate)</span></span></li>
    {hasFree && <li className="flex gap-3"><Ico d="M7 19V5l10 14V5 M4.5 10h15 M4.5 14h15" /><span className="text-muted">Free shipping within Nigeria on orders over <b className="text-ink">{money(settings.freeShippingThreshold)}</b>. International delivery is quoted by email.</span></li>}
  </ul>
}

function Ico({ d }: { d: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
}

export function TrustRow() {
  const items: [string, string, string][] = [
    ['M4 12a8 8 0 1 1 3 6.2 M4 18v-5h5', 'Free returns', 'Within 30 days, unworn'],
    ['M6 11V8a6 6 0 0 1 12 0v3 M5 11h14v10H5z', 'Secure checkout', 'Encrypted payment'],
    ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4', 'Authentic quality', 'Made and checked in studio'],
  ]
  return <ul className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-3 border-y border-line py-4 text-sm min-[480px]:grid-cols-3 sm:grid-cols-[minmax(0,1fr)] lg:grid-cols-3" style={plain}>
    {items.map(([d, t, s]) => <li key={t} className="flex min-w-0 items-center gap-3 min-[480px]:flex-col min-[480px]:items-start sm:flex-row sm:items-center lg:flex-col lg:items-start"><Ico d={d} /><span className="min-w-0"><b className="block">{t}</b><span className="text-xs text-muted">{s}</span></span></li>)}
  </ul>
}
