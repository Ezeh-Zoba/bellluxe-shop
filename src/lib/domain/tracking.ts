// Guest order tracking: order number + the email on the order. Any mismatch (unknown order, wrong email,
// malformed input) gets the SAME generic answer so the endpoint cannot be used to discover which order numbers
// exist or which emails have ordered. The route adds a strict per-IP rate limit on top.
import { getDb } from '@/lib/services'
import type { Order } from '@/lib/types'
import { clone, errorMessage, normalizeEmail } from './util'

export const TRACK_NOT_FOUND = 'We could not find an order matching those details'

/** An Order without anything internal: no account id, payment reference, bookkeeping flags or staff notes. */
export type PublicOrder = Omit<Order, 'userId' | 'paymentReference' | 'stockDeducted' | 'creditSettled' | 'history'> & {
  history: { status: Order['status']; at: string }[]
}

export function toPublicOrder(order: Order): PublicOrder {
  const o = clone(order)
  const { userId: _u, paymentReference: _p, stockDeducted: _s, creditSettled: _c, history, ...rest } = o
  // Timeline notes are written for staff ("Stock was NOT deducted ...") and are not shown publicly.
  return { ...rest, history: (history ?? []).map(h => ({ status: h.status, at: h.at })) }
}

export type TrackOrderInput = { orderId: string; email: string }
export type TrackOrderResult = { ok: true; order: PublicOrder } | { ok: false; error: string }

const notFound = (): TrackOrderResult => ({ ok: false, error: TRACK_NOT_FOUND })

export async function trackOrder(input: TrackOrderInput): Promise<TrackOrderResult> {
  const rawId = typeof input?.orderId === 'string' ? input.orderId.trim().toUpperCase() : ''
  const email = normalizeEmail(input?.email)
  if (!rawId || !email || rawId.length > 40 || email.length > 254) return notFound()
  const digits = /^(?:BL)?[\s#-]*(\d{1,12})$/.exec(rawId.replace(/^#/, ''))?.[1] // "10001", "#10001", "BL 10001", "BL-10001"
  const id = digits ? `BL-${digits}` : rawId
  try {
    const order = await (await getDb()).getOrder(id)
    if (!order || normalizeEmail(order.email) !== email) return notFound()
    return { ok: true, order: toPublicOrder(order) }
  } catch (e) {
    console.error(`[tracking] lookup failed: ${errorMessage(e)}`)
    return notFound()
  }
}
