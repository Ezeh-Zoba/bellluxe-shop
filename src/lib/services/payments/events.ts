// Shared helpers for the payments adapters. The mock hosted checkout posts the same
// JSON shape Paystack does, so one parser serves both adapters.
import type { Payments } from '../contracts'

export type PaymentEvent = NonNullable<Awaited<ReturnType<Payments['parseWebhook']>>>

/** Paystack deals in kobo (1/100 naira). Everything else in the app is whole naira. */
export const toKobo = (naira: number) => Math.round(naira * 100)
export const fromKobo = (kobo: number) => kobo / 100

/**
 * Turns a Paystack-style webhook body into the normalised event the domain layer
 * handles, or null for events we do not act on.
 *   charge.success    -> 'charge.success'  (data.reference, data.amount in kobo)
 *   charge.failed     -> 'charge.failed'   (not sent by Paystack for normal checkouts; the mock uses it)
 *   refund.processed  -> 'refund'          (data.transaction_reference is the ORIGINAL payment reference)
 */
export function toPaymentEvent(body: unknown): PaymentEvent | null {
  if (!body || typeof body !== 'object') return null
  const { event, data } = body as { event?: unknown; data?: Record<string, unknown> }
  if (!data || typeof data !== 'object') return null

  let type: PaymentEvent['type']
  let reference: unknown
  if (event === 'charge.success' || event === 'charge.failed') {
    type = event
    reference = data.reference
  } else if (event === 'refund.processed') {
    type = 'refund'
    reference = data.transaction_reference ?? data.reference
  } else {
    return null
  }

  const kobo = Number(data.amount)
  if (typeof reference !== 'string' || !reference || !Number.isFinite(kobo)) return null
  return { type, reference, amount: fromKobo(kobo) }
}
