// POST /api/payments/webhook
// Called by Paystack (header x-paystack-signature) or by the mock pay page (header x-mock-signature).
// The RAW body text is passed to Payments.parseWebhook, which verifies the signature (HMAC over the exact
// bytes) and returns a normalised event. Invalid signature -> 401 (a signed event type we never act on is
// acknowledged with 200 instead, see isIgnorableEvent). Processing is idempotent, so provider retries are
// safe; we answer 500 on a processing error precisely so the provider retries.
import { handlePaymentEvent } from '@/lib/domain/checkout'
import { json } from '@/lib/domain/http'
import { revalidateStorefront } from '@/lib/domain/revalidate'
import { getPayments, isValidWebhookSignature } from '@/lib/services'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BYTES = 1_000_000

// parseWebhook answers null both for a bad signature and for a validly signed event nobody acts on
// (Paystack also sends refund.pending, transfer.*, ...). A non-2xx reply makes Paystack retry those for 72 hours,
// so the route asks isValidWebhookSignature (mode-aware: Paystack HMAC when live) to tell them apart: a correctly
// signed but unhandled event is acknowledged with 200, anything else unsigned or mis-signed gets 401.

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text() // must stay the untouched raw text: re-serialised JSON would break the signature
  if (raw.length > MAX_BYTES) return json({ ok: false, error: 'Payload too large.' }, 413)
  const signature = request.headers.get('x-paystack-signature') ?? request.headers.get('x-mock-signature')

  let event: Awaited<ReturnType<Awaited<ReturnType<typeof getPayments>>['parseWebhook']>>
  try {
    event = await (await getPayments()).parseWebhook(raw, signature)
  } catch (e) {
    console.error(`[api/payments/webhook] could not parse webhook: ${e instanceof Error ? e.message : String(e)}`)
    return json({ ok: false, error: 'Invalid webhook payload.' }, 400)
  }
  if (!event) {
    // null = bad signature OR a validly signed event nobody acts on. Ask the adapter's signature check which.
    let signed = false
    try {
      signed = await isValidWebhookSignature(raw, signature)
    } catch (e) {
      console.error(`[api/payments/webhook] signature check failed: ${e instanceof Error ? e.message : String(e)}`)
    }
    if (signed) return json({ ok: true, ignored: true }) // signed but nothing to do: 200 so the provider stops retrying
    return json({ ok: false, error: 'Invalid signature.' }, 401)
  }

  try {
    await handlePaymentEvent(event)
  } catch (e) {
    console.error(`[api/payments/webhook] processing failed for ${event.type}: ${e instanceof Error ? e.message : String(e)}`)
    return json({ ok: false, error: 'Processing failed.' }, 500)
  }
  revalidateStorefront() // stock may have changed
  return json({ ok: true })
}
