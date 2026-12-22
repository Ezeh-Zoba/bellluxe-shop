'use server'

// Server action behind the mock hosted checkout (/dev/pay). It plays the part of Paystack:
// it settles the payment in the mock registry, calls the REAL webhook route with a mock
// event, then sends the shopper to the callback URL exactly like Paystack's redirect would.
import { redirect } from 'next/navigation'
import { getDb, modes } from '@/lib/services'
import { requestOrigin } from '@/lib/services/auth/shared'
import { MOCK_SIGNATURE, getMockPayment, mockWebhookBody, settleMockPayment } from '@/lib/services/payments/mock'
import { devToolsAllowed } from '../guard'

const FAILED = '/cart?payment=failed'

/** Only same-origin callbacks are followed (no open redirect); anything else falls back to the standard callback route. */
function callbackTarget(raw: string, origin: string, reference: string): string {
  let url: URL
  try {
    url = new URL(raw, origin)
  } catch {
    url = new URL('/api/payments/callback', origin)
  }
  if (url.origin !== origin) url = new URL('/api/payments/callback', origin)
  url.searchParams.set('reference', reference)
  return url.pathname + url.search
}

export async function completeMockPayment(formData: FormData): Promise<void> {
  if (modes.payments !== 'mock' || !devToolsAllowed()) throw new Error('Mock payments are not available.')

  const reference = String(formData.get('reference') ?? '').trim()
  const succeed = formData.get('outcome') === 'success'
  if (!reference) redirect(FAILED)

  // The amount comes from what the server knows, never from the form (that field is only a last resort).
  const order = await (await getDb()).getOrderByReference(reference)
  const amount = getMockPayment(reference)?.amount ?? order?.total ?? Number(formData.get('amount'))
  if (!Number.isFinite(amount)) redirect(FAILED)

  settleMockPayment(reference, succeed ? 'success' : 'failed', { orderId: order?.id, amount, email: order?.email })

  // The same call Paystack makes. If it cannot be delivered, the callback route still settles the
  // order through Payments.verify, so the shopper is never stranded.
  const origin = await requestOrigin()
  try {
    const res = await fetch(`${origin}/api/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-mock-signature': MOCK_SIGNATURE },
      body: mockWebhookBody(succeed ? 'charge.success' : 'charge.failed', reference, amount),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) console.warn(`[pay:mock] webhook answered ${res.status} for ${reference}`)
  } catch (err) {
    console.warn(`[pay:mock] could not reach the webhook at ${origin}/api/payments/webhook:`, err instanceof Error ? err.message : err)
  }

  if (!succeed) redirect(FAILED)
  redirect(callbackTarget(String(formData.get('callback') ?? ''), origin, reference))
}
