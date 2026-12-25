// Signed, expiring tokens for the MOCK email-verification link (/dev/verify-email?token=...).
// Pure functions (no cookies, no database) so they can be unit tested. Live mode never uses
// these: Firebase hosts the real verification link.
import { createHmac, timingSafeEqual } from 'node:crypto'

/** How long a verification link stays valid. Firebase's own links last 3 days. */
export const VERIFY_TOKEN_TTL_MS = 3 * 24 * 60 * 60 * 1000

/** Shortest time between two verification emails for one account. */
export const VERIFY_RESEND_COOLDOWN_MS = 60 * 1000

const mac = (secret: string, userId: string, email: string, expires: number) =>
  createHmac('sha256', secret).update(`verify|${userId}|${email}|${expires}`).digest('base64url')

/** Token format: base64url(userId).base64url(email).expiresMs.signature. The email is signed, so changing it voids the link. */
export function signVerifyToken(secret: string, userId: string, email: string, now = Date.now(), ttl = VERIFY_TOKEN_TTL_MS): string {
  const expires = now + ttl
  const b = (s: string) => Buffer.from(s).toString('base64url')
  return `${b(userId)}.${b(email)}.${expires}.${mac(secret, userId, email, expires)}`
}

/** Returns who the token is for, or null when it is malformed, tampered with or expired. */
export function readVerifyToken(secret: string, token: string, now = Date.now()): { userId: string; email: string } | null {
  const parts = String(token ?? '').split('.')
  if (parts.length !== 4) return null
  try {
    const userId = Buffer.from(parts[0], 'base64url').toString('utf8')
    const email = Buffer.from(parts[1], 'base64url').toString('utf8')
    const expires = Number(parts[2])
    if (!userId || !email || !Number.isFinite(expires) || expires <= now) return null
    const want = Buffer.from(mac(secret, userId, email, expires))
    const got = Buffer.from(parts[3])
    return got.length === want.length && timingSafeEqual(got, want) ? { userId, email } : null
  } catch {
    return null
  }
}

/** Whole seconds left before another verification email may be sent, or 0 when sending is allowed. */
export function resendWaitSeconds(sentAt: string | undefined, now = Date.now(), cooldown = VERIFY_RESEND_COOLDOWN_MS): number {
  const at = sentAt ? Date.parse(sentAt) : NaN
  if (!Number.isFinite(at)) return 0
  const left = at + cooldown - now
  return left > 0 ? Math.ceil(left / 1000) : 0
}
