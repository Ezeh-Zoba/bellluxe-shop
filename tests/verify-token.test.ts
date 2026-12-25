// Mock email-verification links: signed, expiring tokens, and the resend cooldown.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readVerifyToken, resendWaitSeconds, signVerifyToken, VERIFY_RESEND_COOLDOWN_MS, VERIFY_TOKEN_TTL_MS } from '../src/lib/services/auth/verify-token'

const NOW = Date.parse('2026-12-25T10:00:00Z')

describe('verify token', () => {
  it('round-trips the user id and email', () => {
    const t = signVerifyToken('s3cret', 'u_abc', 'a@example.com', NOW)
    assert.deepEqual(readVerifyToken('s3cret', t, NOW + 1000), { userId: 'u_abc', email: 'a@example.com' })
  })
  it('rejects a different secret', () => {
    assert.equal(readVerifyToken('other', signVerifyToken('s3cret', 'u_abc', 'a@example.com', NOW), NOW), null)
  })
  it('rejects an expired token', () => {
    const t = signVerifyToken('s3cret', 'u_abc', 'a@example.com', NOW)
    assert.equal(readVerifyToken('s3cret', t, NOW + VERIFY_TOKEN_TTL_MS + 1), null)
  })
  it('rejects a token whose user or email was edited', () => {
    const [u, e, x, sig] = signVerifyToken('s3cret', 'u_abc', 'a@example.com', NOW).split('.')
    const b = (s: string) => Buffer.from(s).toString('base64url')
    assert.equal(readVerifyToken('s3cret', [b('u_other'), e, x, sig].join('.'), NOW), null)
    assert.equal(readVerifyToken('s3cret', [u, b('b@example.com'), x, sig].join('.'), NOW), null)
    assert.equal(readVerifyToken('s3cret', [u, e, String(Number(x) + 99999999), sig].join('.'), NOW), null)
  })
  it('rejects junk', () => {
    for (const t of ['', 'abc', 'a.b.c', 'a.b.c.d.e', '...']) assert.equal(readVerifyToken('s3cret', t, NOW), null)
  })
})

describe('resendWaitSeconds', () => {
  it('allows sending when nothing was sent yet', () => {
    assert.equal(resendWaitSeconds(undefined, NOW), 0)
    assert.equal(resendWaitSeconds('not a date', NOW), 0)
  })
  it('counts down inside the cooldown and opens after it', () => {
    const sent = new Date(NOW).toISOString()
    assert.equal(resendWaitSeconds(sent, NOW + 10_000), 50)
    assert.equal(resendWaitSeconds(sent, NOW + VERIFY_RESEND_COOLDOWN_MS), 0)
  })
})
