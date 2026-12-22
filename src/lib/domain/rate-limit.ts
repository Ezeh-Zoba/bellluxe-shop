// Simple in-memory fixed-window rate limiter, keyed by an arbitrary string (usually "route:ip").
//
// Best-effort only: state lives in this server process. On serverless/multi-instance hosting it
// slows abuse but does not strictly cap it. Swap for a shared store (Upstash/Vercel KV) when going live.

type Entry = { count: number; resetAt: number }

const g = globalThis as typeof globalThis & { __blRate?: Map<string, Entry> }
const store = (g.__blRate ??= new Map<string, Entry>())
const MAX_KEYS = 10_000

export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSec: number }

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  if (store.size > MAX_KEYS) {
    for (const [k, v] of store) if (v.resetAt <= now) store.delete(k)
    if (store.size > MAX_KEYS) store.clear() // under sustained attack, fail open rather than leak memory
  }
  let entry = store.get(key)
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs }
    store.set(key, entry)
  }
  entry.count += 1
  const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
  if (entry.count > limit) return { ok: false, remaining: 0, retryAfterSec }
  return { ok: true, remaining: Math.max(0, limit - entry.count), retryAfterSec }
}

/** Best guess at the caller's IP (Vercel and most proxies set x-forwarded-for). */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return headers.get('x-real-ip')?.trim() || headers.get('cf-connecting-ip')?.trim() || 'unknown'
}

/** Read a positive integer from an env var, else the fallback. */
export function envLimit(name: string, fallback: number): number {
  const n = Number(process.env[name])
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback
}
