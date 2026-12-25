// Helpers shared by the auth adapters (auth/mock.ts and auth/firebase.ts) and the
// /dev tooling. Server-only: uses next/headers and next/navigation.
import { randomBytes } from 'node:crypto'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { passwordProblem } from '../../password-policy'
import type { Session } from '../../types'

/** Name of the session cookie. Mock: signed base64url JSON. Live: the Firebase session cookie. */
export const SESSION_COOKIE = 'bl_session'

/** Shown when a password is tried on an account that signs in with Google (and nowhere else, so it never says anything new). */
export const GOOGLE_ONLY_LOGIN = 'This account signs in with Google. Choose "Continue with Google", or use "Forgot password" to set a password.'

/** 14 days, which is also the longest a Firebase session cookie can live. */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 14

export const sessionCookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  secure: process.env.NODE_ENV === 'production',
  maxAge: SESSION_MAX_AGE,
})

// ---------------------------------------------------------------------------
// Input rules
// ---------------------------------------------------------------------------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const normalizeEmail = (email: string) => (email ?? '').trim().toLowerCase()

/** Returns a message the form can show, or null when the input is fine. */
export function validateSignUp(input: { email: string; password: string; name: string }): string | null {
  if (!EMAIL_RE.test(normalizeEmail(input.email))) return 'Enter a valid email address.'
  if (!input.name?.trim()) return 'Enter your name.'
  return passwordProblem(input.password ?? '')
}

// Letters and digits that cannot be confused with each other (no I, L, O, 0, 1).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/** A referral code such as AMARA7K2: up to 5 letters of the name plus 3 random characters. Caller checks uniqueness. */
export function makeReferralCode(name: string): string {
  const letters = name.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 5).toUpperCase()
  const tail = Array.from(randomBytes(3), b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
  return (letters || 'BLX') + tail
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------
/** Only same-site paths may be used as a post-login destination (no open redirects). */
export const isSafeNext = (p: unknown): p is string => typeof p === 'string' && /^\/(?!\/)[^\\\s]*$/.test(p)

const loginUrl = (next?: string | null) => (isSafeNext(next) ? `/login?next=${encodeURIComponent(next)}` : '/login')

/** Best effort: Next does not expose the pathname to Server Components, so this reads headers a proxy may set. */
async function currentPath(): Promise<string | undefined> {
  try {
    const h = await headers()
    return h.get('x-pathname') ?? h.get('next-url') ?? undefined
  } catch {
    return undefined
  }
}

/**
 * Shared body of requireUser()/requireAdmin(). Signed out: redirect to /login (with ?next= when the
 * destination is known). Signed in but not an admin: send them to their account, never back to
 * /login, so a signed-in customer cannot get stuck in a login redirect loop.
 */
export async function requireSession(get: () => Promise<Session | null>, role: 'user' | 'admin'): Promise<Session> {
  const session = await get()
  if (!session) redirect(loginUrl(role === 'admin' ? '/admin' : await currentPath()))
  if (role === 'admin' && session.role !== 'admin') redirect('/account')
  return session
}

// ---------------------------------------------------------------------------
// Links and mail
// ---------------------------------------------------------------------------
/** Public origin of the current request (proxy aware), falling back to NEXT_PUBLIC_SITE_URL. */
export async function requestOrigin(): Promise<string> {
  try {
    const h = await headers()
    const host = (h.get('x-forwarded-host') ?? h.get('host'))?.split(',')[0].trim()
    if (host) {
      const proto = h.get('x-forwarded-proto')?.split(',')[0].trim() ?? (/^(localhost|127\.|\[::1\])/.test(host) ? 'http' : 'https')
      return `${proto}://${host}`
    }
  } catch {
    // not inside a request
  }
  return (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

/** Minimal password-reset email. The auth adapters build this themselves because they must not call the domain layer. */
export function passwordResetEmail({ name, link }: { name?: string; link: string }) {
  const hello = name ? `Hi ${esc(name.split(' ')[0])},` : 'Hello,'
  return {
    subject: 'Reset your Belluxe Studios password',
    text: `${name ? `Hi ${name.split(' ')[0]},` : 'Hello,'}\n\nUse this link to choose a new password:\n${link}\n\nIf you did not ask for this, you can ignore this email.\n\nBelluxe Studios`,
    html: `<!doctype html><html><body style="margin:0;background:#faf9f6;font-family:Georgia,'Times New Roman',serif;color:#191815">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #d7d3ca;border-radius:16px"><tr><td style="padding:32px">
<p style="margin:0 0 18px;font-size:13px;letter-spacing:.18em;text-transform:uppercase;color:#625e55">Belluxe Studios</p>
<h1 style="margin:0 0 14px;font-size:24px;font-weight:600">Reset your password</h1>
<p style="margin:0 0 22px;line-height:1.55">${hello}<br>Use the button below to choose a new password.</p>
<p style="margin:0 0 26px"><a href="${esc(link)}" style="display:inline-block;background:#191815;color:#faf9f6;text-decoration:none;padding:13px 26px;border-radius:999px">Choose a new password</a></p>
<p style="margin:0;font-size:13px;color:#625e55;line-height:1.5">If you did not ask for this, you can ignore this email.</p>
</td></tr></table></td></tr></table></body></html>`,
  }
}
