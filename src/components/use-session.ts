'use client'

// Client view of "who is signed in?". The storefront catalog pages are static, so the header
// cannot read the session on the server. This asks a tiny no-store endpoint instead
// (src/app/(frontend)/account/session/route.ts, backed by getAuth().getSession()).
import { useEffect, useState } from 'react'
import type { MarketCode } from '@/lib/pricing/markets'

export type SessionInfo =
  | { signedIn: false }
  | { signedIn: true; name: string; email: string; picture?: string; role: 'customer' | 'admin'; firstOrderDiscountAvailable: boolean; market?: MarketCode }

const FRESH_MS = 4000
let last: { at: number; value: SessionInfo } | null = null
let inflight: Promise<SessionInfo> | null = null
const listeners = new Set<(value: SessionInfo) => void>()

/** Call right before a sign-in so the next page re-checks the cookie. */
export function invalidateSession() {
  last = null
  inflight = null
}

/** Tell every mounted header/menu/popup the answer right now (used after sign-out). */
export function publishSession(value: SessionInfo) {
  last = { at: Date.now(), value }
  inflight = null
  listeners.forEach(listener => listener(value))
}

function load(): Promise<SessionInfo> {
  if (last && Date.now() - last.at < FRESH_MS) return Promise.resolve(last.value)
  inflight ??= fetch('/account/session', { cache: 'no-store', credentials: 'same-origin' })
    .then(r => (r.ok ? (r.json() as Promise<SessionInfo>) : { signedIn: false as const }))
    .catch(() => ({ signedIn: false as const }))
    .then(value => {
      last = { at: Date.now(), value }
      inflight = null
      return value
    })
  return inflight
}

/** `undefined` while the first check is in flight (render a neutral state). */
export function useSession(): SessionInfo | undefined {
  const [info, setInfo] = useState<SessionInfo | undefined>(undefined)
  useEffect(() => {
    let live = true
    const listener = (value: SessionInfo) => { if (live) setInfo(value) }
    listeners.add(listener)
    load().then(listener)
    return () => { live = false; listeners.delete(listener) }
  }, [])
  return info
}
