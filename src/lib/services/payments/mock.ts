// MOCK Payments adapter. There is no real gateway: initialize() hands back a link to
// the fake hosted checkout at /dev/pay, whose buttons settle the payment and call the
// real webhook route, so the order, stock and email logic runs exactly as it will with
// Paystack. The registry below lives on globalThis (shared across HMR and layers) and is
// NOT shared between serverless instances: mock payments are for local dev and demos.
import { randomBytes } from 'node:crypto'
import type { Payments } from '../contracts'
import { toKobo, toPaymentEvent } from './events'

/** Value of the `x-mock-signature` header the mock checkout sends with its webhook. */
export const MOCK_SIGNATURE = 'ok'

export type MockPayment = {
  reference: string
  orderId: string
  /** Whole naira. */
  amount: number
  email: string
  callbackUrl: string
  status: 'pending' | 'success' | 'failed'
  createdAt: string
}

const MAX_RECORDS = 500
const g = globalThis as typeof globalThis & { __belluxeMockPayments?: Map<string, MockPayment> }
const registry = () => (g.__belluxeMockPayments ??= new Map<string, MockPayment>())

export const getMockPayment = (reference: string): MockPayment | undefined => registry().get(reference)

/**
 * Marks a mock payment settled. If the registry has lost it (server restarted while the
 * checkout page was open) it is re-created from `fallback`, so the page keeps working.
 */
export function settleMockPayment(
  reference: string,
  status: 'success' | 'failed',
  fallback?: Partial<Pick<MockPayment, 'orderId' | 'amount' | 'email' | 'callbackUrl'>>,
): MockPayment | undefined {
  const reg = registry()
  let rec = reg.get(reference)
  if (!rec && fallback?.amount !== undefined) {
    rec = {
      reference, orderId: fallback.orderId ?? '', amount: fallback.amount, email: fallback.email ?? '',
      callbackUrl: fallback.callbackUrl ?? '', status: 'pending', createdAt: new Date().toISOString(),
    }
    reg.set(reference, rec)
  }
  if (rec) rec.status = status
  return rec
}

/** The JSON the mock checkout POSTs to /api/payments/webhook (Paystack's shape, amount in kobo). */
export const mockWebhookBody = (type: 'charge.success' | 'charge.failed', reference: string, amountNaira: number) =>
  JSON.stringify({
    event: type,
    data: { reference, amount: toKobo(amountNaira), currency: 'NGN', status: type === 'charge.success' ? 'success' : 'failed' },
  })

/** Mock twin of isValidPaystackSignature (payments/paystack.ts): true when the header is the mock checkout's. */
export function isValidMockSignature(_rawBody: string, signature: string | null | undefined): boolean {
  return signature === MOCK_SIGNATURE
}

const mockPayments: Payments = {
  async initialize({ orderId, amount, email, callbackUrl }) {
    const reference = `MOCK-${orderId}-${randomBytes(3).toString('hex')}`
    const reg = registry()
    reg.set(reference, { reference, orderId, amount, email, callbackUrl, status: 'pending', createdAt: new Date().toISOString() })
    if (reg.size > MAX_RECORDS) reg.delete(reg.keys().next().value as string) // Map keeps insertion order: drop the oldest
    const query = new URLSearchParams({ reference, amount: String(amount), callback: callbackUrl })
    return { reference, checkoutUrl: `/dev/pay?${query}` }
  },

  async verify(reference) {
    const rec = registry().get(reference)
    if (!rec) return { status: 'failed', amount: 0 }
    // Still pending means the shopper never finished on the checkout page.
    return { status: rec.status === 'success' ? 'success' : rec.status === 'failed' ? 'failed' : 'abandoned', amount: rec.amount }
  },

  async parseWebhook(rawBody, signature) {
    if (!isValidMockSignature(rawBody, signature)) return null
    try {
      return toPaymentEvent(JSON.parse(rawBody))
    } catch {
      return null
    }
  },
}

export default mockPayments

export { isValidMockSignature as isValidPaystackSignature }
