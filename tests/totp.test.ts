// Admin two-factor sign-in: RFC 6238 vectors, the +-1 step window, replay refusal, secret encryption at rest,
// the proof cookie, recovery codes and the 5-wrong-codes lockout (against a tiny in-memory user store).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { confirmEnrolment, redeemRecoveryCode, verifyAdminCode, withoutMfa } from '../src/lib/domain/mfa'
import { decryptText, encryptText, findRecovery, generateRecoveryCodes, hashRecovery, makeProofCookie, normalizeRecovery, proofCookieValid } from '../src/lib/domain/mfa-crypto'
import { base32Decode, base32Encode, checkTotp, generateTotpSecret, otpauthUrl, totpCode, totpCodeAtStep, totpStep, verifyTotp } from '../src/lib/domain/totp'
import type { User } from '../src/lib/types'
import type { Db } from '../src/lib/services/contracts'

// RFC 6238 appendix B: the SHA-1 secret is the ASCII string 12345678901234567890; the table lists 8-digit codes.
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'))
const VECTORS: [number, string][] = [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']]

describe('totp', () => {
  it('matches the RFC 6238 test vectors (8 digits) and their 6-digit truncations', () => {
    for (const [t, want] of VECTORS) {
      assert.equal(totpCodeAtStep(RFC_SECRET, totpStep(t * 1000), 8), want, `T=${t}`)
      assert.equal(totpCodeAtStep(RFC_SECRET, totpStep(t * 1000)), want.slice(2), `T=${t} (6 digits)`)
    }
  })
  it('round-trips base32 and ignores case, spaces and padding when decoding', () => {
    const bytes = Buffer.from('Belluxe Studios!')
    assert.deepEqual(base32Decode(base32Encode(bytes)), bytes)
    assert.deepEqual(base32Decode(base32Encode(bytes).toLowerCase().replace(/(.{4})/g, '$1 ') + '===='), bytes)
    assert.throws(() => base32Decode('not-base32-1'))
    assert.match(generateTotpSecret(), /^[A-Z2-7]{32}$/)
  })
  it('accepts the previous, current and next step only', () => {
    const now = 1_700_000_000_000
    const step = totpStep(now)
    for (const d of [-1, 0, 1]) assert.equal(verifyTotp(RFC_SECRET, totpCodeAtStep(RFC_SECRET, step + d), { nowMs: now }), step + d)
    for (const d of [-2, 2, 10]) assert.equal(verifyTotp(RFC_SECRET, totpCodeAtStep(RFC_SECRET, step + d), { nowMs: now }), null)
  })
  it('takes typed codes with spaces and refuses anything that is not 6 digits', () => {
    const now = 1_700_000_000_000
    const c = totpCode(RFC_SECRET, now)
    assert.equal(verifyTotp(RFC_SECRET, `${c.slice(0, 3)} ${c.slice(3)}`, { nowMs: now }), totpStep(now))
    for (const bad of ['', '12345', '1234567', 'abcdef', null, undefined, 123456]) assert.equal(verifyTotp(RFC_SECRET, bad, { nowMs: now }), null)
  })
  it('refuses a code whose step was already used, and says it was a replay', () => {
    const now = 1_700_000_000_000
    const step = totpStep(now)
    const code = totpCode(RFC_SECRET, now)
    assert.deepEqual(checkTotp(RFC_SECRET, code, { nowMs: now }), { step })
    assert.deepEqual(checkTotp(RFC_SECRET, code, { nowMs: now, lastStep: step }), { step: null, replay: true })
    assert.deepEqual(checkTotp(RFC_SECRET, totpCodeAtStep(RFC_SECRET, step - 1), { nowMs: now, lastStep: step }), { step: null, replay: true })
    assert.deepEqual(checkTotp(RFC_SECRET, '000000', { nowMs: now, lastStep: step }), { step: null, replay: false })
  })
  it('builds the otpauth link for the issuer', () => {
    const url = otpauthUrl('admin@belluxe.test', RFC_SECRET)
    assert.ok(url.startsWith('otpauth://totp/Belluxe%20Studios%3Aadmin%40belluxe.test?'))
    assert.ok(url.includes(`secret=${RFC_SECRET}`) && url.includes('issuer=Belluxe%20Studios'))
  })
})

describe('mfa-crypto', () => {
  it('encrypts the secret as iv.tag.ciphertext and decrypts it only with the same key', () => {
    const enc = encryptText(RFC_SECRET, 'secret-a')
    assert.equal(enc.split('.').length, 3)
    assert.ok(!enc.includes(RFC_SECRET))
    assert.notEqual(enc, encryptText(RFC_SECRET, 'secret-a')) // fresh IV every time
    assert.equal(decryptText(enc, 'secret-a'), RFC_SECRET)
    assert.throws(() => decryptText(enc, 'secret-b'))
    const [iv, tag, ct] = enc.split('.')
    assert.throws(() => decryptText([iv, tag, Buffer.from(Buffer.from(ct, 'base64url').map(b => b ^ 1)).toString('base64url')].join('.'), 'secret-a'))
    assert.throws(() => decryptText('nonsense', 'secret-a'))
  })
  it('issues a proof cookie that only works for the same user, enrolment and time', () => {
    const now = Date.now()
    const c = makeProofCookie('u_admin', '2026-12-25T00:00:00.000Z', now)
    assert.equal(proofCookieValid(c, 'u_admin', '2026-12-25T00:00:00.000Z', now + 1000), true)
    assert.equal(proofCookieValid(c, 'u_other', '2026-12-25T00:00:00.000Z', now + 1000), false) // another user's cookie
    assert.equal(proofCookieValid(c, 'u_admin', '2026-12-26T00:00:00.000Z', now + 1000), false) // 2FA was reset and re-enrolled
    assert.equal(proofCookieValid(c, 'u_admin', undefined, now + 1000), false)
    assert.equal(proofCookieValid(c, 'u_admin', '2026-12-25T00:00:00.000Z', now + 12 * 3600_000 + 1), false) // expired
    const [uid, exp, sig] = c.split('.')
    assert.equal(proofCookieValid([uid, Number(exp) + 3600_000, sig].join('.'), 'u_admin', '2026-12-25T00:00:00.000Z', now), false) // extended expiry
    assert.equal(proofCookieValid(undefined, 'u_admin', '2026-12-25T00:00:00.000Z', now), false)
  })
  it('makes 8 distinct recovery codes, matched without regard to case or dashes', () => {
    const codes = generateRecoveryCodes()
    assert.equal(new Set(codes).size, 8)
    assert.ok(codes.every(c => /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(c)))
    const hashes = codes.map(c => hashRecovery(normalizeRecovery(c)))
    assert.equal(findRecovery(hashes, codes[3].toLowerCase().replace('-', ' ')), 3)
    assert.equal(findRecovery(hashes, 'AAAAA-AAAAA'), -1)
    assert.equal(findRecovery(hashes, 'short'), -1)
  })
})

// A user store with the two Db methods the mfa module uses.
function store(initial: Partial<User> = {}) {
  let user = { id: 'u1', email: 'a@b.test', name: 'A', role: 'admin', provider: 'password', emailVerified: true, referralCode: 'X', firstOrderDiscountAvailable: false, rewardCredit: 0, addresses: [], createdAt: 'x', ...initial } as User
  const db = { getUser: async () => structuredClone(user), saveUser: async (u: User) => { user = structuredClone(u); return u } } as unknown as Db
  return { db, get: () => user }
}

describe('admin two-factor flow', () => {
  it('enrols with a correct first code, stores only ciphertext and hashes, and returns 8 recovery codes once', async () => {
    const s = store()
    const wrong = await confirmEnrolment(s.db, 'u1', RFC_SECRET, '000000')
    assert.equal(wrong.ok, false)
    const res = await confirmEnrolment(s.db, 'u1', RFC_SECRET, totpCode(RFC_SECRET))
    assert.equal(res.ok, true)
    const u = s.get()
    assert.ok(u.totpEnabledAt && u.totpSecret && u.totpSecret !== RFC_SECRET)
    assert.equal(decryptText(u.totpSecret), RFC_SECRET)
    assert.equal(u.totpRecoveryHashes?.length, 8)
    const codes = (res as { recoveryCodes: string[] }).recoveryCodes
    assert.equal(codes.length, 8)
    assert.ok(!JSON.stringify(u).includes(codes[0]))
    assert.equal((await confirmEnrolment(s.db, 'u1', RFC_SECRET, totpCode(RFC_SECRET))).ok, false) // already enrolled
    assert.equal('totpSecret' in withoutMfa(u), false)
  })
  it('refuses a reused code without counting it, and a recovery code works exactly once', async () => {
    const s = store()
    const first = await confirmEnrolment(s.db, 'u1', RFC_SECRET, totpCode(RFC_SECRET))
    const codes = (first as { recoveryCodes: string[] }).recoveryCodes
    const again = await verifyAdminCode(s.db, 'u1', totpCode(RFC_SECRET)) // same step as enrolment
    assert.equal(again.ok, false)
    assert.match((again as { error: string }).error, /already used/)
    assert.equal(s.get().totpFailCount, undefined)
    assert.equal((await redeemRecoveryCode(s.db, 'u1', codes[0])).ok, true)
    assert.equal((await redeemRecoveryCode(s.db, 'u1', codes[0])).ok, false)
    assert.equal(s.get().totpRecoveryHashes?.length, 7)
  })
  it('locks for 10 minutes after 5 wrong codes, even for a correct one, and a success clears the count', async () => {
    const s = store()
    await confirmEnrolment(s.db, 'u1', RFC_SECRET, totpCodeAtStep(RFC_SECRET, totpStep() - 1))
    for (let i = 0; i < 4; i++) assert.equal((await verifyAdminCode(s.db, 'u1', '000000')).ok, false)
    assert.equal(s.get().totpFailCount, 4)
    const good = await verifyAdminCode(s.db, 'u1', totpCode(RFC_SECRET)) // 4 wrong, then a right one: no lock, count cleared
    assert.equal(good.ok, true)
    assert.equal(s.get().totpFailCount, undefined)
    let last: Awaited<ReturnType<typeof verifyAdminCode>> = { ok: true }
    for (let i = 0; i < 5; i++) last = await verifyAdminCode(s.db, 'u1', '000000')
    assert.equal(last.ok === false && last.locked, true)
    const until = Date.parse(s.get().totpLockedUntil as string)
    assert.ok(until > Date.now() + 9 * 60_000 && until <= Date.now() + 10 * 60_000)
    const locked = await verifyAdminCode(s.db, 'u1', totpCodeAtStep(RFC_SECRET, totpStep() + 1))
    assert.equal(locked.ok === false && locked.locked, true)
    assert.equal((await redeemRecoveryCode(s.db, 'u1', 'AAAAA-AAAAA')).ok, false)
  })
  it('is only for admins', async () => {
    const s = store({ role: 'customer' })
    assert.equal((await confirmEnrolment(s.db, 'u1', RFC_SECRET, totpCode(RFC_SECRET))).ok, false)
  })
})
