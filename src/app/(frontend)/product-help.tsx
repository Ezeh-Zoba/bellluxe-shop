'use client'

// Buying-confidence helpers for the product page. The most-picked size and delivery dates are SAMPLE
// figures; Notify me is real (POST /api/stock-alerts).
import Link from 'next/link'
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useMarket } from '@/components/market-context'
import { money } from '@/components/money'
import { SubmitButton } from '@/components/spinner'
import { useToast } from '@/components/toast'
import { postJson } from '@/lib/post-json'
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
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<'idle' | 'sending' | 'sent'>('idle')
  useEffect(() => { try { const saved = localStorage.getItem(EMAIL_KEY); if (saved) setEmail(saved) } catch { /* storage unavailable */ } }, [])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const value = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) { setError('Enter a valid email address.'); return }
    setError(''); setPhase('sending')
    const r = await postJson<{ ok?: boolean }>('/api/stock-alerts', { email: value, slug, ...(color ? { color } : {}), ...(size ? { size } : {}) }, { fallbackError: 'We could not save your alert. Please try again.' })
    if (r.ok && r.data?.ok === true) {
      try { localStorage.setItem(EMAIL_KEY, value) } catch { /* ignore */ }
      setPhase('sent')
      toast.success('We will email you when it is back.')
      return
    }
    setError(!r.ok ? (r.status === 429 ? 'Too many requests. Please try again in a few minutes.' : r.error) : 'We could not save your alert. Please try again.')
    toast.error('Could not save your alert. Please try again.')
    setPhase('idle')
  }
  return <div className={compact ? 'mt-3' : 'mt-5 rounded-3xl border border-line p-4'} style={plain}>
    <p className={compact ? 'text-xs font-semibold' : 'font-semibold'}>Notify me when it&rsquo;s back</p>
    {phase === 'sent' ? <p role="status" className="mt-2 text-sm text-muted">Done. We&rsquo;ll email <b className="break-all text-ink">{email.trim()}</b> as soon as {name} is back in stock.</p>
      : <form onSubmit={submit} noValidate className={`mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 ${compact ? '' : 'sm:grid-cols-[minmax(0,1fr)_auto]'}`}>
        <label className="sr-only" htmlFor={fieldId}>Email address</label>
        <input id={fieldId} type="email" inputMode="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); if (error) setError('') }} placeholder="you@example.com" aria-invalid={Boolean(error)} aria-describedby={error ? `${fieldId}-e` : undefined} className="min-h-11 min-w-0 rounded-full border border-line bg-paper px-4 text-[16px] leading-6 text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none" />
        <SubmitButton pending={phase === 'sending'} pendingLabel="Saving…" className="font-display min-h-11 rounded-full bg-brand px-5 text-xs uppercase tracking-wider text-on-brand disabled:opacity-50">Notify me</SubmitButton>
        {error && <p id={`${fieldId}-e`} role="alert" className={`text-sm text-[#b91c1c] ${compact ? '' : 'sm:col-span-2'}`}>{error}</p>}
      </form>}
  </div>
}

function Ico({ d }: { d: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
}

/**
 * Compact buying-confidence rows under the add-to-bag area. Delivery numbers come from the store settings;
 * the return window matches the Shipping & returns page (14 days, unworn, tags attached).
 */
export function TrustRow({ settings }: { settings: StoreSettings }) {
  const { market, name } = useMarket()
  const free = settings.freeShippingThreshold > 0
  const truck = 'M3 7h11v9H3z M14 10h4l3 3v3h-7 M7 19a1.5 1.5 0 1 0 0-.01 M17 19a1.5 1.5 0 1 0 0-.01'
  // Outside Nigeria the delivery fee is quoted per order. Returns and payment terms for those markets are not set yet, so no promise is made here.
  const items: [string, string, ReactNode][] = market !== 'NG' ? [[truck, `Delivery to ${name}`, 'We quote the delivery fee for your order.']] : [
    [truck, 'Delivery across Nigeria', <>Lagos {money(settings.shippingLagos)} · other states {money(settings.shippingNigeria)}{free && <> · free over {money(settings.freeShippingThreshold)}</>}</>],
    ['M4 12a8 8 0 1 1 3 6.2 M4 18v-5h5', 'Easy returns', <>14 days from delivery, unworn with tags attached. <Link href="/shipping-returns" className="underline underline-offset-4 hover:text-ink">Details</Link></>],
    ['M6 11V8a6 6 0 0 1 12 0v3 M5 11h14v10H5z', 'Secure checkout with Paystack', 'Pay by card, bank transfer or USSD.'],
  ]
  return <ul className="mt-5 grid divide-y divide-line rounded-2xl border border-line px-4 text-sm" style={plain}>
    {items.map(([d, t, s]) => <li key={t} className="flex min-w-0 gap-3 py-3"><Ico d={d} /><span className="min-w-0"><b className="block text-ink">{t}</b><span className="text-muted">{s}</span></span></li>)}
  </ul>
}