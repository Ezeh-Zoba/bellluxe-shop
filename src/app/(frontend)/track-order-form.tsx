'use client'

// Guest order lookup: order number + the email on the order -> POST /api/track-order (rate limited, one generic
// error for any mismatch). The result reuses the account order-detail pieces (timeline, tracking, lines, totals).
import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { FormNotice, TextField } from '@/components/form-fields'
import { StatusChip } from '@/components/status-chip'
import { outline, plain, primary } from '@/components/ui'
import type { PublicOrder } from '@/lib/domain' // type only: erased at build, nothing server-side reaches the browser
import { formatStamp } from './_lib/format'
import { OrderLines, OrderTimeline, OrderTotals, TrackingBlock } from './order-parts'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function TrackOrderForm({ initialOrder = '' }: { initialOrder?: string }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [orderId, setOrderId] = useState(initialOrder)
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<{ orderId?: string; email?: string }>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [order, setOrder] = useState<PublicOrder | null>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const id = orderId.trim().toUpperCase()
    const next: typeof errors = {}
    if (id.length < 4) next.orderId = 'Enter your order number, like BL-10001.'
    if (!EMAIL.test(email.trim())) next.email = 'Enter the email address used for the order.'
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length) { requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); return }
    setBusy(true)
    try {
      const res = await fetch('/api/track-order', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orderId: id, email: email.trim() }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; order?: PublicOrder; error?: unknown } | null
      if (data?.ok === true && data.order) { setOrder(data.order); setBusy(false); return }
      setOrder(null)
      setFormError(res.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : typeof data?.error === 'string' && data.error ? data.error : 'We could not find an order with those details. Check the order number and email, then try again.')
    } catch {
      setFormError('Network problem. Check your connection and try again.')
    }
    setBusy(false)
  }

  if (order) {
    const a = order.address
    return <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h2 className="truncate font-editorial text-3xl sm:text-4xl">{order.id}</h2><p className="mt-1 text-sm text-muted" style={plain}>Placed {formatStamp(order.createdAt)}</p></div>
        <StatusChip status={order.status} />
      </div>
      {order.status === 'pending' && <FormNotice kind="info">We have not received payment for this order yet. If you have just paid, check again in a minute or two.</FormNotice>}
      <div className="rounded-3xl border border-line bg-paper p-4 sm:p-6">
        <h3 className="mb-4 font-editorial text-xl sm:text-2xl">Progress</h3>
        <div className="rounded-2xl bg-panel p-4"><OrderTimeline order={order} /></div>
      </div>
      <TrackingBlock order={order} />
      <div className="rounded-3xl border border-line bg-paper p-4 sm:p-6">
        <h3 className="mb-2 font-editorial text-xl sm:text-2xl">Items</h3>
        <OrderLines lines={order.lines} />
        <div className="mt-4 border-t border-line pt-4"><OrderTotals order={order} /></div>
      </div>
      <p className="text-sm text-muted" style={plain}>Delivering to {order.name}, {[a?.city, a?.state, a?.country].filter(Boolean).join(', ')}. Last updated {formatStamp(order.updatedAt)}.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => { setOrder(null); setEmail('') }} className={`${outline} min-h-11 px-5`}>Track another order</button>
        <Link href="/contact" className={`${outline} min-h-11 px-5`}>Contact us</Link>
      </div>
    </div>
  }

  return <form ref={formRef} onSubmit={submit} noValidate className="grid gap-4">
    {formError && <FormNotice kind="error">{formError}</FormNotice>}
    <TextField name="orderId" label="Order number" autoComplete="off" placeholder="BL-10001" value={orderId} onChange={e => { setOrderId(e.target.value); if (errors.orderId) setErrors(p => ({ ...p, orderId: undefined })) }} error={errors.orderId} />
    <TextField name="email" label="Email" type="email" autoComplete="email" inputMode="email" hint="The email address you used at checkout." value={email} onChange={e => { setEmail(e.target.value); if (errors.email) setErrors(p => ({ ...p, email: undefined })) }} error={errors.email} />
    <button type="submit" disabled={busy} className={primary}>{busy ? 'Looking up…' : 'Track order'}</button>
    <p className="text-sm text-muted" style={plain}>Have an account? <Link href="/login?next=%2Faccount%2Forders" className="underline underline-offset-4">Sign in</Link> to see all your orders.</p>
  </form>
}
