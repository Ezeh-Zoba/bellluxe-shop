// Fixed-window rate limiting: the counting both Db adapters share (db/rate-window.ts), and the mock adapter on top of it.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { decideHit, hitMemoryWindow, windowBounds } from '../src/lib/services/db/rate-window'

const WINDOW = 60_000
const T0 = 10 * WINDOW // aligned to a window start, so offsets below are easy to read

describe('hitMemoryWindow', () => {
  it('allows up to the limit, then blocks', () => {
    const store = new Map()
    const results = Array.from({ length: 5 }, () => hitMemoryWindow(store, 'a', 3, WINDOW, T0))
    assert.deepEqual(results.map(r => r.ok), [true, true, true, false, false])
    assert.deepEqual(results.map(r => r.remaining), [2, 1, 0, 0, 0])
  })

  it('reports how long until the window resets', () => {
    const store = new Map()
    hitMemoryWindow(store, 'a', 1, WINDOW, T0 + 10_000)
    const blocked = hitMemoryWindow(store, 'a', 1, WINDOW, T0 + 10_000)
    assert.equal(blocked.ok, false)
    assert.equal(blocked.retryAfterSec, 50)
    assert.equal(hitMemoryWindow(store, 'a', 1, WINDOW, T0 + 59_500).retryAfterSec, 1)
  })

  it('starts a fresh count in the next window', () => {
    const store = new Map()
    for (let i = 0; i < 3; i++) hitMemoryWindow(store, 'a', 2, WINDOW, T0)
    assert.equal(hitMemoryWindow(store, 'a', 2, WINDOW, T0 + WINDOW - 1).ok, false)
    const next = hitMemoryWindow(store, 'a', 2, WINDOW, T0 + WINDOW)
    assert.equal(next.ok, true)
    assert.equal(next.remaining, 1)
  })

  it('counts each key on its own', () => {
    const store = new Map()
    hitMemoryWindow(store, 'contact:1.1.1.1', 1, WINDOW, T0)
    assert.equal(hitMemoryWindow(store, 'contact:1.1.1.1', 1, WINDOW, T0).ok, false)
    assert.equal(hitMemoryWindow(store, 'contact:2.2.2.2', 1, WINDOW, T0).ok, true)
    assert.equal(hitMemoryWindow(store, 'login:1.1.1.1', 1, WINDOW, T0).ok, true)
  })
})

describe('decideHit', () => {
  it('does not ask for a write once the caller is already over the limit', () => {
    assert.equal(decideHit(2, 3, T0, WINDOW).nextCount, 3)
    assert.equal(decideHit(3, 3, T0, WINDOW).nextCount, null)
    assert.equal(decideHit(3, 3, T0, WINDOW).ok, false)
  })
  it('aligns windows to the clock', () => {
    assert.deepEqual(windowBounds(T0 + 12_345, WINDOW), { start: T0, end: T0 + WINDOW })
  })
})

describe('mock Db hitRateLimit', () => {
  it('is wired to the same semantics', async () => {
    const { default: mockDb } = await import('../src/lib/services/db/mock')
    const key = `test:${Math.random()}`
    const r = [] as boolean[]
    for (let i = 0; i < 4; i++) r.push((await mockDb.hitRateLimit(key, 3, 3_600_000)).ok)
    assert.deepEqual(r, [true, true, true, false])
  })
})
