'use server'

// Server actions for the admin two-step sign-in screens. Thin: they validate the input, call src/lib/domain/mfa.ts and set
// or clear cookies. Each starts with requireAdminForMfa(), which only lets through a signed-in admin who has NOT passed
// the check yet (the admin's own actions use requireAdminSession(), which demands the proof).
import { cookies } from 'next/headers'
import QRCode from 'qrcode'
import { confirmEnrolment, MFA_COOKIE, MFA_SETUP_COOKIE, MFA_SETUP_MS, newEnrolmentSecret, redeemRecoveryCode, verifyAdminCode } from '@/lib/domain/mfa'
import { decryptText, encryptText, makeProofCookie, MFA_PROOF_MS } from '@/lib/domain/mfa-crypto'
import { formatSecret, otpauthUrl } from '@/lib/domain/totp'
import { getDb } from '@/lib/services'
import { requireAdminForMfa } from './_lib/guard'

const CONFIRMED = 'confirmed' // no dots: the setup cookie is `uid.expiresAt.<secret or this marker>`

type Fail = { ok: false; error: string; alreadyEnrolled?: boolean }

const cookieOptions = (maxAgeMs: number) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  secure: process.env.NODE_ENV === 'production',
  maxAge: Math.floor(maxAgeMs / 1000),
})

/** Typed codes are short; anything long or not text is refused before any work is done. */
const readCode = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 && v.length <= 32 ? v : null)

/** Issues the 12-hour proof, bound to this user and this enrolment. */
async function grantProof(userId: string) {
  const user = await (await getDb()).getUser(userId)
  if (!user?.totpEnabledAt) throw new Error('Forbidden')
  ;(await cookies()).set(MFA_COOKIE, makeProofCookie(userId, user.totpEnabledAt), cookieOptions(MFA_PROOF_MS))
}

/** Step 1 of enrolment: a new secret, kept (encrypted) in a short-lived cookie until the first code is confirmed. */
export async function beginEnrolAction(): Promise<Fail | { ok: true; secret: string; url: string; qr: string }> {
  const { session, enrolled } = await requireAdminForMfa()
  if (enrolled) return { ok: false, error: 'Two-step sign-in is already set up. Enter a code from your authenticator app.', alreadyEnrolled: true }
  const secret = newEnrolmentSecret()
  const url = otpauthUrl(session.email, secret)
  ;(await cookies()).set(MFA_SETUP_COOKIE, encryptText(`${session.userId}.${Date.now() + MFA_SETUP_MS}.${secret}`), cookieOptions(MFA_SETUP_MS))
  const svg = await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 2 })
  return { ok: true, secret: formatSecret(secret), url, qr: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }
}

/**
 * Step 2: the first code proves the app has the secret. Returns the recovery codes, once.
 * The admin proof cookie is NOT issued yet: setting a cookie in a server action makes Next re-render the page, which would swap this
 * screen for the admin before the recovery codes were seen. Instead a marker ("this browser confirmed the code") replaces the setup
 * cookie, and finishEnrolAction() turns it into the proof when the admin says they saved the codes.
 */
export async function confirmEnrolAction(code: unknown): Promise<Fail | { ok: true; recoveryCodes: string[] }> {
  const { session } = await requireAdminForMfa()
  const typed = readCode(code)
  if (!typed) return { ok: false, error: 'Enter the 6-digit code from your authenticator app.' }
  const jar = await cookies()
  let secret = ''
  try {
    const [uid, exp, ...rest] = decryptText(jar.get(MFA_SETUP_COOKIE)?.value ?? '').split('.')
    if (uid === session.userId && Number(exp) > Date.now()) secret = rest.join('.')
  } catch { /* missing, tampered or from another key: handled below */ }
  if (!secret) return { ok: false, error: 'This set-up has expired. Start again to get a new key.' }
  const res = await confirmEnrolment(await getDb(), session.userId, secret, typed)
  if (!res.ok) return { ok: false, error: res.error, alreadyEnrolled: res.alreadyEnrolled }
  jar.set(MFA_SETUP_COOKIE, encryptText(`${session.userId}.${Date.now() + MFA_SETUP_MS}.${CONFIRMED}`), cookieOptions(MFA_SETUP_MS))
  return { ok: true, recoveryCodes: res.recoveryCodes ?? [] }
}

/** Step 3: "I saved the recovery codes". Opens the admin, but only for the browser that just confirmed a code. */
export async function finishEnrolAction(): Promise<{ ok: true } | Fail> {
  const { session } = await requireAdminForMfa().catch(() => ({ session: null }))
  const jar = await cookies()
  let confirmed = false
  try {
    const [uid, exp, marker] = decryptText(jar.get(MFA_SETUP_COOKIE)?.value ?? '').split('.')
    confirmed = Boolean(session) && uid === session?.userId && Number(exp) > Date.now() && marker === CONFIRMED
  } catch { /* missing or tampered */ }
  if (!session || !confirmed) return { ok: false, error: 'This set-up step has expired. Reload the page and enter a code from your authenticator app.' }
  jar.delete(MFA_SETUP_COOKIE)
  await grantProof(session.userId)
  return { ok: true }
}

/** Sign-in step for an enrolled admin: the 6-digit code. */
export async function verifyCodeAction(code: unknown): Promise<{ ok: true } | Fail> {
  const { session, enrolled } = await requireAdminForMfa()
  if (!enrolled) return { ok: false, error: 'Two-step sign-in is not set up yet.' }
  const typed = readCode(code)
  if (!typed) return { ok: false, error: 'Enter the 6-digit code from your authenticator app.' }
  const res = await verifyAdminCode(await getDb(), session.userId, typed)
  if (!res.ok) return { ok: false, error: res.error }
  await grantProof(session.userId)
  return { ok: true }
}

/** Fallback when the phone is lost: one of the eight recovery codes. It works once. */
export async function verifyRecoveryAction(code: unknown): Promise<{ ok: true; remaining: number } | Fail> {
  const { session, enrolled } = await requireAdminForMfa()
  if (!enrolled) return { ok: false, error: 'Two-step sign-in is not set up yet.' }
  const typed = readCode(code)
  if (!typed) return { ok: false, error: 'Enter one of your recovery codes.' }
  const res = await redeemRecoveryCode(await getDb(), session.userId, typed)
  if (!res.ok) return { ok: false, error: res.error }
  await grantProof(session.userId)
  return { ok: true, remaining: res.remaining ?? 0 }
}
