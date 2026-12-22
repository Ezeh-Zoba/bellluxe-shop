'use client'

// Small client helpers for /order-confirmation.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useBag } from '@/components/bag-context'
import { outline, plain, primary } from '@/components/ui'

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
  const [gaveUp, setGaveUp] = useState(false)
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
    return <p role="status" className="mt-5 flex items-center gap-2 text-sm text-muted" style={plain}>
      <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-warn" />Checking with the payment provider…
    </p>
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
