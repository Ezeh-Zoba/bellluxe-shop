// Concurrency rules for single-use discount codes and the pending -> paid claim, against the MOCK database.
//   MOCK_DB_PERSIST=0 pnpm dlx tsx --test tests/discount-and-payment-races.test.ts      (or: pnpm test:unit)
// The mock follows the same rules as the Firestore adapter (shared in db/discount-rules.ts), but the Firestore
// transaction itself is only exercised against a real project: see docs/testing.md.
process.env.MOCK_DB_PERSIST = '0'
import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'

const { getDb } = await import('../src/lib/services')
const { placeOrder, handlePaymentEvent } = await import('../src/lib/domain/checkout')
const { setOrderStatus, markOrderPaid } = await import('../src/lib/domain/orders')

const addr = { line1: '1 Test Street', city: 'Ikeja', state: 'Lagos', country: 'Nigeria', phone: '08012345678' }
let slug = ''
let size: string | undefined
const base = (email: string, discountCode?: string) => ({ lines: [{ slug, qty: 1, ...(size ? { size } : {}) }], email, name: 'Test Buyer', address: addr, discountCode, origin: 'http://localhost:3100' })
let n = 0
const newCode = async (extra: Record<string, unknown> = {}) => {
  const db = await getDb()
  const code = `RACE${++n}-${Math.random().toString(36).slice(2, 7)}`.toUpperCase()
  await db.saveDiscount({ code, type: 'percent', value: 10, singleUse: true, firstOrderOnly: false, redeemed: false, source: 'manual', ...extra } as never)
  return code
}

before(async () => {
  const db = await getDb()
  const p = (await db.listProducts()).find(x => x.availability === 'available' && (x.stock == null || x.stock > 5))
  assert.ok(p, 'the seed catalogue has an available product')
  slug = p.slug
  size = p.variants[0]?.sizes?.[0]
})

describe('single-use discount codes', () => {
  it('two checkouts racing for one code: exactly one gets it', async () => {
    const code = await newCode()
    const [a, b] = await Promise.all([placeOrder(base('a@example.com', code)), placeOrder(base('b@example.com', code))])
    assert.equal([a, b].filter(r => r.ok).length, 1)
    const loser = [a, b].find(r => !r.ok)
    assert.ok(loser && !loser.ok && loser.fieldErrors?.discountCode)
  })

  it('the same customer coming back after a failed payment can use it again', async () => {
    const code = await newCode()
    assert.equal((await placeOrder(base('same@example.com', code))).ok, true)
    assert.equal((await placeOrder(base('same@example.com', code))).ok, true)
  })

  it('cancelling the unpaid order gives the code back to everyone', async () => {
    const code = await newCode()
    const first = await placeOrder(base('first@example.com', code))
    assert.ok(first.ok)
    assert.equal((await placeOrder(base('other@example.com', code))).ok, false)
    assert.equal((await setOrderStatus(first.orderId, 'cancelled', {})).ok, true)
    assert.equal((await placeOrder(base('other@example.com', code))).ok, true)
  })

  it('paying spends the code; later orders are refused as used', async () => {
    const code = await newCode()
    const o = await placeOrder(base('payer@example.com', code))
    assert.ok(o.ok)
    const db = await getDb()
    const order = await db.getOrder(o.orderId)
    await handlePaymentEvent({ type: 'charge.success', reference: order!.paymentReference!, amount: order!.total })
    const d = await db.getDiscount(code)
    assert.equal(d?.redeemed, true)
    assert.equal(d?.redeemedByOrder, o.orderId)
    const late = await placeOrder(base('late@example.com', code))
    assert.equal(late.ok, false)
  })

  it('a code that is not single-use is never held', async () => {
    const code = await newCode({ singleUse: false })
    const [a, b] = await Promise.all([placeOrder(base('x@example.com', code)), placeOrder(base('y@example.com', code))])
    assert.ok(a.ok && b.ok)
  })
})

describe('the pending -> paid claim', () => {
  it('only one of two concurrent claims wins', async () => {
    const o = await placeOrder(base('claim@example.com'))
    assert.ok(o.ok)
    const db = await getDb()
    const stored = (await db.getOrder(o.orderId))!
    const copy = () => ({ ...structuredClone(stored), status: 'paid' as const })
    const results = await Promise.all([db.claimPendingOrder(copy()), db.claimPendingOrder(copy())])
    assert.deepEqual(results.sort(), [false, true])
  })

  it('markOrderPaid run twice at once (no lock) deducts stock and redeems the code only once', async () => {
    const db = await getDb()
    const code = await newCode()
    const o = await placeOrder(base('twice@example.com', code))
    assert.ok(o.ok)
    const before = (await db.getProduct(slug))!.stock
    const stored = (await db.getOrder(o.orderId))!
    await Promise.all([markOrderPaid(db, structuredClone(stored)), markOrderPaid(db, structuredClone(stored))])
    const after = (await db.getProduct(slug))!.stock
    if (typeof before === 'number') assert.equal(before - (after as number), 1, 'stock went down by one item, not two')
    assert.equal((await db.getOrder(o.orderId))!.status, 'paid')
    assert.equal((await db.getDiscount(code))!.redeemedByOrder, o.orderId)
  })
})
