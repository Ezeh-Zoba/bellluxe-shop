'use client'

// Small client helpers for /order-confirmation.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useBag } from '@/components/bag-context'
import { Spinner } from '@/components/spinner'
import { useToast } from '@/components/toast'
import { outline, plain, primary } from '@/components/ui'

/**
 * Shows "Payment confirmed" once per order. The page re-renders on every refresh and reload, so a sessionStorage
 * marker (plus a ref for Strict Mode) keeps the toast from repeating.
 */
export function PaymentConfirmedToast({ orderId }: { orderId: string }) {
  const toast = useToast()
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    const key = `belluxe-paid-toast:${orderId}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch { /* storage blocked: the ref still limits it to once per visit */ }
    toast.success('Payment confirmed. A receipt is on its way.')
  }, [orderId, toast])
  return null
}

/** The order is paid, so the bag it was made from is spent. Clears it once, after the bag has loaded. */
export function ClearBag() {
  const { ready, clear } = useBag()
  const done = useRef(false)
  useEffect(() => {
    if (!ready || done.current) return
    done.current = true
    clear()
  }, [ready, clear])
  return null
}

const POLL_MS = 3000
const MAX_POLLS = 20

/**
 * Payment confirmation (webhook) can lag the browser redirect by a few seconds: re-check for about a
 * minute. If it is still pending after that, say so plainly instead of spinning forever. The bag is
 * deliberately left alone while an order is pending, so trying again is always possible.
 */
export function PendingRefresh() {
  const router = useRouter()
  const toast = useToast()
  const [gaveUp, setGaveUp] = useState(false)
  const toasted = useRef(false)
  useEffect(() => {
    if (!gaveUp || toasted.current) return
    toasted.current = true
    toast.info('We could not confirm your payment yet. We will email you as soon as it clears.', { duration: 8000 })
  }, [gaveUp, toast])
  useEffect(() => {
    let tries = 0
    const timer = setInterval(() => {
      tries += 1
      router.refresh()
      if (tries >= MAX_POLLS) {
        clearInterval(timer)
        setGaveUp(true)
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [router])

  if (!gaveUp) {
    return <div className="mt-5" aria-busy="true">
      <p role="status" className="flex items-center gap-2 text-sm text-muted" style={plain}><Spinner />Confirming your payment…</p>
      <div aria-hidden="true" className="mt-4 grid max-w-lg gap-2"><div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-4/5" /></div>
    </div>
  }
  return <div role="status" className="mt-5 rounded-2xl border border-line bg-panel p-4 text-sm" style={plain}>
    <p className="font-semibold">This is taking longer than usual.</p>
    <p className="mt-1 text-muted">If you finished paying, you do not need to pay again. We will email you as soon as the payment is confirmed, and the order will show in your account. If you closed the payment window, you can start again.</p>
    <div className="mt-3 flex flex-wrap gap-3">
      <button type="button" className={outline} onClick={() => router.refresh()}>Check again</button>
      <Link href="/checkout" className={primary}>Back to checkout</Link>
    </div>
  </div>
}
