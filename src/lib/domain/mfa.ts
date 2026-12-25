// Admin two-factor sign-in: enrolment, code and recovery-code checks, and the lockout. Works on the User document through
// the Db service, so it is identical for the mock and Firestore adapters. No cookies here (the server actions set them).
//
// State lives on the user document (totp* fields in types.ts), never in memory, so it holds across serverless instances.
// Read-modify-write steps run inside withLock(), which serialises them within one server instance.
import { withLock } from './lock'
import { MFA_COOKIE, decryptText, encryptText, findRecovery, generateRecoveryCodes, hashRecovery, normalizeRecovery } from './mfa-crypto'
import { checkTotp, generateTotpSecret } from './totp'
import type { Db } from '../services/contracts'
import type { User } from '../types'

export { MFA_COOKIE }
/** Holds the not-yet-confirmed secret while an admin enrols (encrypted, 15 minutes). */
export const MFA_SETUP_COOKIE = 'bl_mfa_setup'
export const MFA_SETUP_MS = 15 * 60 * 1000

export const MAX_WRONG_CODES = 5
export const FAIL_WINDOW_MS = 10 * 60 * 1000
export const LOCKOUT_MS = 10 * 60 * 1000

const TOTP_FIELDS = ['totpSecret', 'totpEnabledAt', 'totpLastStep', 'totpRecoveryHashes', 'totpFailCount', 'totpFailAt', 'totpLockedUntil'] as const

/** The user without any two-factor data. Use it before a User goes to a Client Component, JSON response or log. */
export function withoutMfa<T extends User>(user: T): T {
  const copy = { ...user }
  for (const k of TOTP_FIELDS) delete copy[k]
  return copy
}

export const isEnrolled = (u: Pick<User, 'totpSecret' | 'totpEnabledAt'> | null | undefined): boolean => Boolean(u?.totpSecret && u.totpEnabledAt)

export type MfaResult = { ok: true } | { ok: false; error: string; locked?: boolean; alreadyEnrolled?: boolean }

const lockedMessage = (until: string) => {
  const mins = Math.max(1, Math.ceil((Date.parse(until) - Date.now()) / 60_000))
  return `Too many wrong codes. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`
}

const isLocked = (u: User, now: number) => Boolean(u.totpLockedUntil && Date.parse(u.totpLockedUntil) > now)

/** Counts one wrong code; the fifth inside 10 minutes starts a 10-minute lockout. Returns the user to save and the message. */
function withFailure(u: User, now: number): { user: User; error: string; locked: boolean } {
  const fresh = !u.totpFailAt || now - Date.parse(u.totpFailAt) >= FAIL_WINDOW_MS
  const count = (fresh ? 0 : u.totpFailCount ?? 0) + 1
  const user: User = { ...u, totpFailCount: count, totpFailAt: fresh ? new Date(now).toISOString() : u.totpFailAt }
  if (count >= MAX_WRONG_CODES) {
    user.totpLockedUntil = new Date(now + LOCKOUT_MS).toISOString()
    return { user, error: lockedMessage(user.totpLockedUntil), locked: true }
  }
  return { user, error: `That code is not right. ${MAX_WRONG_CODES - count} attempt${MAX_WRONG_CODES - count === 1 ? '' : 's'} left before a 10-minute pause.`, locked: false }
}

function withoutFailures(u: User): User {
  const user = { ...u }
  delete user.totpFailCount
  delete user.totpFailAt
  delete user.totpLockedUntil
  return user
}

const lockKey = (uid: string) => `mfa:${uid}`

/** A fresh secret for the enrolment screen. Nothing is stored yet; the caller keeps it (encrypted) until the first code is confirmed. */
export const newEnrolmentSecret = (): string => generateTotpSecret()

/**
 * First code from the authenticator app. Stores the encrypted secret, marks the account enrolled and returns the one-time
 * recovery codes (plain text, shown once; only hashes are saved).
 */
export async function confirmEnrolment(db: Db, userId: string, secret: string, input: unknown): Promise<MfaResult & { recoveryCodes?: string[] }> {
  return withLock(lockKey(userId), async () => {
    const user = await db.getUser(userId)
    if (!user || user.role !== 'admin') return { ok: false, error: 'Two-step sign-in is only for admin accounts.' }
    if (isEnrolled(user)) return { ok: false, error: 'Two-step sign-in is already set up. Enter a code from your authenticator app.', alreadyEnrolled: true }
    const now = Date.now()
    if (isLocked(user, now)) return { ok: false, error: lockedMessage(user.totpLockedUntil as string), locked: true }
    const checked = checkTotp(secret, input, { nowMs: now })
    if (checked.step === null) {
      const f = withFailure(user, now)
      await db.saveUser(f.user)
      return { ok: false, error: f.error, locked: f.locked }
    }
    const codes = generateRecoveryCodes()
    await db.saveUser({
      ...withoutFailures(user),
      totpSecret: encryptText(secret),
      totpEnabledAt: new Date(now).toISOString(),
      totpLastStep: checked.step,
      totpRecoveryHashes: codes.map(c => hashRecovery(normalizeRecovery(c))),
    })
    return { ok: true, recoveryCodes: codes }
  })
}

/** An authenticator code at sign-in. A repeated (already used) code is refused without counting as a wrong guess. */
export async function verifyAdminCode(db: Db, userId: string, input: unknown): Promise<MfaResult> {
  return withLock(lockKey(userId), async () => {
    const user = await db.getUser(userId)
    if (!user || user.role !== 'admin' || !isEnrolled(user)) return { ok: false, error: 'Two-step sign-in is not set up for this account.' }
    const now = Date.now()
    if (isLocked(user, now)) return { ok: false, error: lockedMessage(user.totpLockedUntil as string), locked: true }
    let secret: string
    try {
      secret = decryptText(user.totpSecret as string)
    } catch {
      return { ok: false, error: 'This account\'s authenticator secret can no longer be read. Ask the site owner to run scripts/reset-admin-2fa.mjs.' }
    }
    const checked = checkTotp(secret, input, { nowMs: now, lastStep: user.totpLastStep })
    if (checked.step !== null) {
      await db.saveUser({ ...withoutFailures(user), totpLastStep: checked.step })
      return { ok: true }
    }
    if (checked.replay) return { ok: false, error: 'That code was already used. Wait for the next code in your app and try again.' }
    const f = withFailure(user, now)
    await db.saveUser(f.user)
    return { ok: false, error: f.error, locked: f.locked }
  })
}

/** A recovery code at sign-in. It works once; the matching hash is removed. Wrong ones count toward the same lockout. */
export async function redeemRecoveryCode(db: Db, userId: string, input: unknown): Promise<MfaResult & { remaining?: number }> {
  return withLock(lockKey(userId), async () => {
    const user = await db.getUser(userId)
    if (!user || user.role !== 'admin' || !isEnrolled(user)) return { ok: false, error: 'Two-step sign-in is not set up for this account.' }
    const now = Date.now()
    if (isLocked(user, now)) return { ok: false, error: lockedMessage(user.totpLockedUntil as string), locked: true }
    const hashes = user.totpRecoveryHashes ?? []
    const at = findRecovery(hashes, input)
    if (at < 0) {
      const f = withFailure(user, now)
      await db.saveUser(f.user)
      return { ok: false, error: f.error.replace('That code is not right.', 'That recovery code is not right.'), locked: f.locked }
    }
    const left = hashes.filter((_, i) => i !== at)
    await db.saveUser({ ...withoutFailures(user), totpRecoveryHashes: left })
    return { ok: true, remaining: left.length }
  })
}
