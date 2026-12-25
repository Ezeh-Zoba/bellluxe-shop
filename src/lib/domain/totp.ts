// Time-based one-time passwords (RFC 6238) for authenticator apps, with no dependency but node:crypto.
// HMAC-SHA1, 30 second step, 6 digits: the defaults every authenticator app (Google Authenticator, Authy, 1Password,
// Microsoft Authenticator) uses. Pure functions only (no cookies, no database), so tests and the e2e helper can import it.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const TOTP_STEP_SECONDS = 30
export const TOTP_DIGITS = 6
export const TOTP_ISSUER = 'Belluxe Studios'

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** RFC 4648 base32 without padding (what authenticator apps expect inside an otpauth link). */
export function base32Encode(bytes: Uint8Array): string {
  let bits = 0
  let value = 0
  let out = ''
  for (const b of bytes) {
    value = (value << 8) | b
    bits += 8
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31]
  return out
}

/** Decodes base32, ignoring case, spaces, dashes and padding. Throws on any other character. */
export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, '')
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const ch of clean) {
    const i = B32.indexOf(ch)
    if (i < 0) throw new Error('Invalid base32 character')
    value = (value << 5) | i
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

/** A new random secret: 20 bytes (160 bits, the RFC 4226 recommendation) as 32 base32 characters. */
export const generateTotpSecret = (): string => base32Encode(randomBytes(20))

/** The step counter for a moment in time (30 second slots since the Unix epoch). */
export const totpStep = (nowMs: number = Date.now()): number => Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS)

/** The 6-digit code for one step counter (RFC 4226 dynamic truncation). */
export function totpCodeAtStep(secret: string, step: number, digits: number = TOTP_DIGITS): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac = createHmac('sha1', base32Decode(secret)).update(counter).digest()
  const offset = mac[mac.length - 1] & 15
  const bin = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3]
  return String(bin % 10 ** digits).padStart(digits, '0')
}

/** The code an authenticator app shows right now. */
export const totpCode = (secret: string, nowMs: number = Date.now()): string => totpCodeAtStep(secret, totpStep(nowMs))

/** What people type: digits only, with spaces and dashes removed. Returns '' unless it is exactly 6 digits. */
export function normalizeCode(input: unknown): string {
  const s = typeof input === 'string' ? input.replace(/[\s-]/g, '') : ''
  return /^\d{6}$/.test(s) ? s : ''
}

const sameText = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/**
 * Checks a typed code against the steps now-1, now and now+1 (clock drift and typing time). Every step is compared in
 * constant time and no early exit, so timing reveals nothing about which step matched.
 * Returns the matching step, or null. `afterStep` refuses any step at or before it (replay protection: a code that
 * was already accepted cannot be used again, nor can an older one).
 */
export function verifyTotp(secret: string, input: unknown, opts: { nowMs?: number; afterStep?: number } = {}): number | null {
  const code = normalizeCode(input)
  if (!code) return null
  const now = totpStep(opts.nowMs)
  let hit: number | null = null
  for (let step = now - 1; step <= now + 1; step++) {
    const match = sameText(totpCodeAtStep(secret, step), code)
    if (match && (opts.afterStep === undefined || step > opts.afterStep) && hit === null) hit = step
  }
  return hit
}

/**
 * Same as verifyTotp, but tells a replayed code apart from a wrong one. `replay` is true when the code is correct
 * for a step that was already used; callers do not count that as a failed guess.
 */
export function checkTotp(secret: string, input: unknown, opts: { nowMs?: number; lastStep?: number } = {}): { step: number } | { step: null; replay: boolean } {
  const fresh = verifyTotp(secret, input, { nowMs: opts.nowMs, afterStep: opts.lastStep })
  if (fresh !== null) return { step: fresh }
  return { step: null, replay: opts.lastStep !== undefined && verifyTotp(secret, input, { nowMs: opts.nowMs }) !== null }
}

/** The link a QR code carries; authenticator apps add the account from it. Defaults (SHA1, 6 digits, 30 s) are left implicit. */
export function otpauthUrl(email: string, secret: string): string {
  const label = encodeURIComponent(`${TOTP_ISSUER}:${email}`)
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(TOTP_ISSUER)}`
}

/** The secret in groups of four, easier to read and type into an app by hand. */
export const formatSecret = (secret: string): string => secret.replace(/(.{4})/g, '$1 ').trim()
