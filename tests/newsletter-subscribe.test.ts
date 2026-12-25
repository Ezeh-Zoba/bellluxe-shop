// Newsletter sign-up against the MOCK database and mail: a second sign-up never mints a second code, the welcome email
// is held back for 10 minutes per address (the pause lives in the database, not in server memory), and an address that
// is already on the list is told apart only inside the admin result, never publicly.
//   MOCK_DB_PERSIST=0 pnpm dlx tsx --test tests/newsletter-subscribe.test.ts      (or: pnpm test:unit)
process.env.MOCK_DB_PERSIST = '0'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

const { getDb, getMail } = await import('../src/lib/services')
const { subscribe } = await import('../src/lib/domain/newsletter')

const welcomes = async (email: string) => (await (await getMail()).outbox()).filter(m => m.to === email)
const wait = () => new Promise(r => setTimeout(r, 50)) // the welcome mail is sent after the response

describe('newsletter subscribe', () => {
  it('a new address gets one code and one welcome email', async () => {
    const email = `new-${Date.now()}@example.com`
    assert.deepEqual(await subscribe({ email, source: 'footer' }), { ok: true })
    await wait()
    assert.equal((await welcomes(email)).length, 1)
    assert.equal((await (await getDb()).getSubscriber(email))?.discountCode?.startsWith('BELL'), true)
  })

  it('signing up again keeps the same code and does not email again inside the pause', async () => {
    const email = `again-${Date.now()}@example.com`
    await subscribe({ email, source: 'footer' })
    const code = (await (await getDb()).getSubscriber(email))?.discountCode
    const second = await subscribe({ email, source: 'popup' })
    const third = await subscribe({ email, source: 'footer' })
    await wait()
    assert.deepEqual([second, third], [{ ok: true, already: true }, { ok: true, already: true }]) // `already` is for the admin only
    assert.equal((await (await getDb()).getSubscriber(email))?.discountCode, code)
    assert.equal((await welcomes(email)).length, 1, 'no flood: still only the first welcome email')
  })

  it('refuses an invalid address', async () => {
    const r = await subscribe({ email: 'not-an-email', source: 'footer' })
    assert.equal(r.ok, false)
  })
})
