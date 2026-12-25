// Rate limiting shared by every server instance: the counters live in the database service
// (getDb().hitRateLimit: a Firestore document per hashed key and window live, an in-memory map in the mock),
// so on Vercel's many serverless instances a cap really is a cap. Fixed window; see docs/security.md.
//
// It FAILS OPEN: if the database call throws, the request is let through (with a warning in the logs).
// A rate-limiter outage must not take checkout or sign-in down with it.
import { getDb } from '@/lib/services'

export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSec: number }

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  try {
    return await (await getDb()).hitRateLimit(key, limit, windowMs)
  } catch (e) {
    console.warn(`[rate-limit] store unavailable, allowing the request: ${e instanceof Error ? e.message : String(e)}`)
    return { ok: true, remaining: limit, retryAfterSec: 0 }
  }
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
