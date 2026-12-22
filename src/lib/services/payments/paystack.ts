// LIVE Payments adapter: Paystack, over plain fetch (no SDK needed).
//   https://paystack.com/docs/api/transaction/
//
// Needs (server-only): PAYSTACK_SECRET_KEY  (sk_test_... first, sk_live_... when you go live)
// Amounts: the interface speaks whole naira, Paystack speaks kobo, so every amount is
// converted at this boundary (x100 going out, /100 coming in).
//
// Webhook route requirements (src/app/api/payments/webhook):
//   - read the body with `await req.text()` and pass THAT string to parseWebhook; the
//     signature is an HMAC of the exact raw bytes, so re-serialised JSON will not verify
//   - pass the `x-paystack-signature` header as `signature`
//   - register https://<your-domain>/api/payments/webhook in the Paystack dashboard
//     (Settings -> API Keys & Webhooks), once for test mode and once for live mode
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Payments } from '../contracts'
import { fromKobo, toKobo, toPaymentEvent } from './events'

const API = 'https://api.paystack.co'

class PaystackError extends Error {
  constructor(message: string, readonly httpStatus: number) {
    super(message)
    this.name = 'PaystackError'
  }
}

function secretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY
  if (!key) throw new Error('PAYSTACK_SECRET_KEY is not set. Add it to the environment (see .env.example and docs/going-live.md).')
  return key
}

async function paystack<T>(pathname: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${pathname}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${secretKey()}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  const json = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null
  if (!res.ok || !json?.status) throw new PaystackError(`Paystack ${res.status}: ${json?.message ?? res.statusText}`, res.status)
  return json.data as T
}

/**
 * True when `signature` is the HMAC-SHA512 of the exact raw body under PAYSTACK_SECRET_KEY.
 * parseWebhook() returns null both for a bad signature AND for a valid event it does not handle
 * (the Payments interface has only one "nothing" value). A webhook route that must answer 401 for
 * the first and 200 for the second can call this first, then parseWebhook().
 */
export function isValidPaystackSignature(rawBody: string, signature: string | null | undefined): boolean {
  const key = process.env.PAYSTACK_SECRET_KEY
  if (!key || !signature) return false
  const expected = createHmac('sha512', key).update(rawBody).digest()
  const given = Buffer.from(signature, 'hex')
  return given.length === expected.length && timingSafeEqual(given, expected)
}

const paystackPayments: Payments = {
  async initialize({ orderId, amount, email, callbackUrl }) {
    // Our own reference (allowed characters: letters, digits, - . =) so the order can store
    // it before the shopper is sent to Paystack. Paystack appends ?trxref=&reference= to callbackUrl.
    const reference = `${orderId}-${randomBytes(4).toString('hex')}`
    const data = await paystack<{ authorization_url: string; reference: string }>('/transaction/initialize', {
      email,
      amount: toKobo(amount),
      currency: 'NGN',
      reference,
      callback_url: callbackUrl,
      metadata: { orderId, custom_fields: [{ display_name: 'Order', variable_name: 'order_id', value: orderId }] },
    })
    return { reference: data.reference, checkoutUrl: data.authorization_url }
  },

  async verify(reference) {
    try {
      const data = await paystack<{ status: string; amount: number }>(`/transaction/verify/${encodeURIComponent(reference)}`)
      // Paystack answers HTTP 200 for every known transaction; the outcome is in data.status.
      const status: 'success' | 'failed' | 'abandoned' =
        data.status === 'success' ? 'success' : data.status === 'failed' || data.status === 'reversed' ? 'failed' : 'abandoned'
      return { status, amount: fromKobo(data.amount) }
    } catch (err) {
      // Unknown reference: Paystack answers 400/404. Anything else (network, auth) is a real error.
      if (err instanceof PaystackError && (err.httpStatus === 400 || err.httpStatus === 404)) return { status: 'failed', amount: 0 }
      throw err
    }
  },

  async parseWebhook(rawBody, signature) {
    if (!isValidPaystackSignature(rawBody, signature)) return null
    try {
      return toPaymentEvent(JSON.parse(rawBody))
    } catch {
      return null
    }
  },
}

export default paystackPayments
