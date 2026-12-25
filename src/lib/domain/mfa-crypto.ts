// Server-only crypto for admin two-factor sign-in: encrypts the TOTP secret at rest, signs the `bl_mfa` proof cookie and
// hashes recovery codes. Uses node:crypto only (no Next imports), so scripts and tests can import it too.
//
// Keys are derived from SESSION_SECRET with HKDF-SHA256, one key per purpose, so the same secret never serves two jobs.
// Rotating SESSION_SECRET therefore makes stored authenticator secrets unreadable: every admin has to re-enrol
// (scripts/reset-admin-2fa.mjs). The mock services fall back to a built-in dev key, exactly like mock auth does.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'

const DEV_SECRET = 'belluxe-mock-session-secret'

function masterSecret(): string {
  const s = process.env.SESSION_SECRET
  if (s) return s
  if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET is not set, so two-step sign-in cannot protect the admin.')
  return DEV_SECRET
}

const keyCache = new Map<string, Buffer>()
function deriveKey(purpose: string, secret = masterSecret()): Buffer {
  const id = `${purpose}:${secret}`
  let key = keyCache.get(id)
  if (!key) {
    key = Buffer.from(hkdfSync('sha256', secret, 'belluxe-studios-mfa', purpose, 32))
    keyCache.set(id, key)
  }
  return key
}

/** AES-256-GCM. Output `iv.tag.ciphertext`, each part base64url. `secret` is for tests and tooling; the app uses SESSION_SECRET. */
export function encryptText(plain: string, secret?: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey('totp-secret-encryption', secret), iv)
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), ct].map(b => b.toString('base64url')).join('.')
}

/** Throws when the value was tampered with, is malformed, or was encrypted under a different SESSION_SECRET. */
export function decryptText(stored: string, secret?: string): string {
  const [iv, tag, ct] = stored.split('.').map(p => Buffer.from(p, 'base64url'))
  if (!iv || !tag || !ct || iv.length !== 12 || tag.length !== 16) throw new Error('Malformed encrypted value')
  const decipher = createDecipheriv('aes-256-gcm', deriveKey('totp-secret-encryption', secret), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8')
}

// ---------------------------------------------------------------------------
// The bl_mfa proof cookie: `uid.expiresAtMs.signature`
// ---------------------------------------------------------------------------
/** Name of the proof cookie. Sign-out (both auth adapters) deletes it. */
export const MFA_COOKIE = 'bl_mfa'

/** Proof lasts 12 hours (shorter than the 14-day sign-in session). */
export const MFA_PROOF_MS = 12 * 60 * 60 * 1000

// The signature also covers the moment two-step sign-in was (re)enabled for the user, so resetting an account's 2FA
// invalidates every proof cookie issued before the reset.
const sign = (uid: string, expiresAt: number, enabledAt: string) =>
  createHmac('sha256', deriveKey('mfa-cookie')).update(`${uid}.${expiresAt}.${enabledAt}`).digest('base64url')

export function makeProofCookie(uid: string, enabledAt: string, now = Date.now()): string {
  const exp = now + MFA_PROOF_MS
  return `${uid}.${exp}.${sign(uid, exp, enabledAt)}`
}

/** True only for an unexpired proof that was issued to exactly this user for their current enrolment. */
export function proofCookieValid(raw: string | undefined, uid: string, enabledAt: string | undefined, now = Date.now()): boolean {
  if (!raw || !enabledAt) return false
  const parts = raw.split('.')
  if (parts.length < 3) return false
  const sig = parts.pop() as string
  const exp = Number(parts.pop())
  const cookieUid = parts.join('.')
  if (cookieUid !== uid || !Number.isFinite(exp) || exp <= now || exp - now > MFA_PROOF_MS + 60_000) return false
  const want = Buffer.from(sign(uid, exp, enabledAt))
  const got = Buffer.from(sig)
  return got.length === want.length && timingSafeEqual(got, want)
}

// ---------------------------------------------------------------------------
// Recovery codes
// ---------------------------------------------------------------------------
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no I, L, O, 0, 1

/** Eight single-use codes such as K7M2P-9XQ4D (50 bits each). Only their hashes are stored. */
export function generateRecoveryCodes(count = 8): string[] {
  return Array.from({ length: count }, () => {
    const raw = Array.from(randomBytes(10), b => ALPHABET[b % ALPHABET.length]).join('')
    return `${raw.slice(0, 5)}-${raw.slice(5)}`
  })
}

/** Case, spaces and the dash do not matter when typing a code. Returns '' when it cannot be a recovery code. */
export function normalizeRecovery(input: unknown): string {
  const s = typeof input === 'string' ? input.toUpperCase().replace(/[\s-]/g, '') : ''
  return /^[A-Z0-9]{10}$/.test(s) ? s : ''
}

export const hashRecovery = (normalized: string): string => createHash('sha256').update(normalized).digest('hex')

/** Index of the stored hash that matches, compared in constant time across the whole list; -1 when none does. */
export function findRecovery(hashes: readonly string[], input: unknown): number {
  const normalized = normalizeRecovery(input)
  if (!normalized) return -1
  const want = Buffer.from(hashRecovery(normalized))
  let found = -1
  hashes.forEach((h, i) => {
    const got = Buffer.from(h)
    if (got.length === want.length && timingSafeEqual(got, want) && found < 0) found = i
  })
  return found
}
