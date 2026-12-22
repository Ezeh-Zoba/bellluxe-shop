// GET /api/payments/callback?reference=REF   (Paystack appends ?trxref=REF&reference=REF)
// The customer's browser lands here after paying. We verify the payment with the provider (same code path
// as the webhook, so whichever arrives first wins and the other is a no-op), then redirect:
//   /order-confirmation?order=<id>&payment=success|pending|failed
//   /checkout?payment=unknown|missing|error     (no such order / bad link / provider unreachable)
import { NextResponse, type NextRequest } from 'next/server'
import { confirmPaymentByReference, PAYMENT_FAILED_NOTE } from '@/lib/domain/checkout'
import { requestOrigin } from '@/lib/domain/http'
import { revalidateStorefront } from '@/lib/domain/revalidate'
import { PAID_STATUSES } from '@/lib/domain/util'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams
  const reference = (params.get('reference') ?? params.get('trxref') ?? '').trim()
  const origin = requestOrigin(request)
  const go = (path: string) => NextResponse.redirect(new URL(path, origin), 303)

  if (!reference) return go('/checkout?payment=missing')

  let order
  try {
    order = await confirmPaymentByReference(reference)
  } catch (e) {
    console.error(`[api/payments/callback] confirm failed: ${e instanceof Error ? e.message : String(e)}`)
    return go('/checkout?payment=error')
  }
  if (!order) return go('/checkout?payment=unknown')

  revalidateStorefront() // stock may have changed
  const failed = order.status === 'pending' && order.history.some(h => h.note === PAYMENT_FAILED_NOTE)
  const state = PAID_STATUSES.includes(order.status) ? 'success' : failed || order.status === 'cancelled' ? 'failed' : 'pending'
  return go(`/order-confirmation?order=${encodeURIComponent(order.id)}&payment=${state}`)
}
