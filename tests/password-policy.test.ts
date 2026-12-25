// The new-account password rules (lowercase, number and special character required; 8 or more characters).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { passwordProblem } from '../src/lib/password-policy'

describe('passwordProblem', () => {
  it('accepts a password that meets every rule (an uppercase letter is not required)', () => {
    assert.equal(passwordProblem('e2e-password-1'), null)
    assert.equal(passwordProblem('bells#2026'), null)
    assert.equal(passwordProblem('Aa1!aaaa'), null)
  })
  it('says what is missing, in plain words', () => {
    assert.match(passwordProblem('abcdefgh') ?? '', /number and include a special character/)
    assert.match(passwordProblem('abcdefg1') ?? '', /special character/)
    assert.match(passwordProblem('ABCDEFG1!') ?? '', /lowercase letter/)
    assert.match(passwordProblem('a1!') ?? '', /at least 8 characters/)
  })
  it('lists every missing rule at once', () => {
    assert.equal(passwordProblem('1234'), 'Your password must be at least 8 characters, include a lowercase letter and include a special character such as ! @ # or $.')
  })
  it('limits the length', () => {
    assert.ok(passwordProblem(`a1!${'x'.repeat(130)}`))
  })
})
