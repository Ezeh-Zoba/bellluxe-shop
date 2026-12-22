'use client'

// "Your payment did not go through" banner for /cart?payment=failed and /checkout?payment=...
// Those two pages can be served statically or from the cache, so the query string is read after mount.
// The bag is never cleared on a failed payment, so "Retry payment" simply goes back to checkout.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { outline, plain, primary } from '@/components/ui'

type Kind = 'failed' | 'cancelled' | 'unconfirmed'

const COPY: Record<Kind, { title: string; body: string }> = {
  failed: {
    title: 'Your payment did not go through.',
    body: 'You have not been charged and your bag is still saved. Try again, or use a different card.',
  },
  cancelled: {
    title: 'Payment cancelled.',
    body: 'You have not been charged and your bag is still saved. Pick up where you left off whenever you are ready.',
  },
  unconfirmed: {
    title: 'We could not confirm that payment just now.',
    body: 'If you were charged, you do not need to pay again: we will email you once it is confirmed and the order will show in your account. Otherwise you can try again.',
  },
}

const kindOf = (value: string | null): Kind | null => {
  if (value === 'failed') return 'failed'
  if (value === 'cancelled' || value === 'canceled') return 'cancelled'
  if (value === 'missing' || value === 'unknown' || value === 'error') return 'unconfirmed'
  return null
}

export function PaymentBanner({ className = 'mb-8' }: { className?: string }) {
  const [kind, setKind] = useState<Kind | null>(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    const read = () => {
      setKind(kindOf(new URLSearchParams(location.search).get('payment')))
      setHidden(false)
    }
    read()
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])

  if (!kind || hidden) return null
  const { title, body } = COPY[kind]
  const onCheckout = typeof location !== 'undefined' && location.pathname.startsWith('/checkout')

  function dismiss() {
    setHidden(true)
    // Drop the flag from the address bar so a refresh does not bring the banner back.
    try {
      const url = new URL(location.href)
      url.searchParams.delete('payment')
      history.replaceState(null, '', url.pathname + url.search + url.hash)
    } catch { /* The banner is already hidden for this visit. */ }
  }

  return <div role="alert" className={`${className} flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-danger/40 bg-danger/10 p-4 sm:p-5`} style={plain}>
    <div className="min-w-0 flex-1">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{body}</p>
    </div>
    <div className="flex shrink-0 flex-wrap gap-2">
      {!onCheckout && <Link href="/checkout" className={primary}>Retry payment</Link>}
      <button type="button" className={outline} onClick={dismiss}>Dismiss</button>
    </div>
  </div>
}

export default PaymentBanner
