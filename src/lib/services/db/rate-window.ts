// Fixed-window counting shared by both Db adapters' hitRateLimit (mock and Firestore), so they behave the same.
//
// Windows are aligned to the clock (window n covers [n*windowMs, (n+1)*windowMs)), which lets the live adapter
// use one document per (key, window) with no read-before-write bookkeeping beyond the document itself.

export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSec: number }

export type WindowHit = RateLimitResult & {
  /** The count to store, or null when nothing needs writing (the caller was already over the limit). */
  nextCount: number | null
  /** When this window ends (epoch ms). */
  windowEnd: number
}

export function windowBounds(now: number, windowMs: number): { start: number; end: number } {
  const start = Math.floor(now / windowMs) * windowMs
  return { start, end: start + windowMs }
}

/** Decide one hit, given how many hits the window has already seen. */
export function decideHit(prevCount: number, limit: number, now: number, windowMs: number): WindowHit {
  const { end } = windowBounds(now, windowMs)
  const retryAfterSec = Math.max(1, Math.ceil((end - now) / 1000))
  // Already at or over the limit: this hit is refused either way, so do not spend a write counting it.
  if (prevCount >= limit) return { ok: false, remaining: 0, retryAfterSec, nextCount: null, windowEnd: end }
  const count = prevCount + 1
  return { ok: true, remaining: Math.max(0, limit - count), retryAfterSec, nextCount: count, windowEnd: end }
}

type Entry = { start: number; count: number }
const MAX_KEYS = 10_000

/** In-memory version (the mock adapter). `store` is kept on globalThis by the caller so hot reloads share it. */
export function hitMemoryWindow(store: Map<string, Entry>, key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  if (store.size > MAX_KEYS) {
    for (const [k, v] of store) if (v.start + windowMs <= now) store.delete(k)
    if (store.size > MAX_KEYS) store.clear() // under sustained attack, fail open rather than leak memory
  }
  const { start } = windowBounds(now, windowMs)
  const entry = store.get(key)
  const prev = entry && entry.start === start ? entry.count : 0
  const hit = decideHit(prev, limit, now, windowMs)
  if (hit.nextCount !== null) store.set(key, { start, count: hit.nextCount })
  return { ok: hit.ok, remaining: hit.remaining, retryAfterSec: hit.retryAfterSec }
}
