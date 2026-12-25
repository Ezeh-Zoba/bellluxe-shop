// Checkout: validate + price + create a PENDING order + start payment; then react to payment events.
//
// placeOrder() never trusts the client: every field is validated, every price is recomputed from the Db
// (pricing.quote), and stock is only CHECKED here. Stock is deducted once, when payment is confirmed
// (orders.markOrderPaid). handlePaymentEvent() is idempotent: webhook + callback can both deliver the
// same success and only the first one changes anything.
//
// placeOrder fieldErrors keys mirror the input shape: email, name, address.line1|line2|city|state|country|phone,
// lines, lines.<i>.slug|qty|color|size, discountCode. Amounts are whole naira.
import { getDb, getPayments } from '@/lib/services'
import type { Db } from '@/lib/services'
import { formatNaira } from '@/lib/emails/format'
import type { Address, Fulfilment, Order } from '@/lib/types'
import { holdDiscountForOrder } from './discounts'
import { orderLockKey, withLock } from './lock'
import { addNote, markOrderPaid, transitionOrder } from './orders'
import { quote } from './pricing'
import { PAID_STATUSES, clone, errorMessage, isRecord, nowIso, round2, stripUndefined, wasEverPaid } from './util'
import {
  parseDiscountCode,
  parseOrderNote,
  parseLineInputs,
  validateAddress,
  validateEmailField,
  validateName,
  validatePickupPhone,
  type FieldErrors,
  type QuoteLineInput,
} from './validation'

export type PlaceOrderInput = {
  lines: QuoteLineInput[]
  email: string
  name: string
  address: Address
  discountCode?: string
  userId?: string | null
  /** Spend referral credit (signed-in users only; the amount is computed server-side). */
  useCredit?: boolean
  /** 'pickup' = collect from the store (free, no address needed). Anything else is a home delivery. */
  fulfilment?: Fulfilment
  /** The customer marked the order as a gift. */
  gift?: boolean
  /** Optional note from the customer (plain text, up to 300 characters). */
  note?: string
  /** Public origin of the site (e.g. https://belluxe.com). Payment returns to `${origin}/api/payments/callback`. */
  origin: string
}
export type PlaceOrderResult =
  | { ok: true; orderId: string; checkoutUrl: string; creditUsed: number; total: number }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }

export type PaymentEvent = { type: 'charge.success' | 'charge.failed' | 'refund'; reference: string; amount: number }

const LATE_PAYMENT_NOTE = 'Payment was received AFTER this order was cancelled. Refund the customer or reinstate the order.'
const REFUND_NOTE = 'Refund reported by the payment provider for a cancelled order.'
/** History note on an order cancelled because the provider reported the payment failed. */
export const PAYMENT_FAILED_NOTE = 'Payment failed'

function parseOrigin(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  try {
    const url = new URL(raw.trim())
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null
  } catch {
    return null
  }
}

// ------------------------------------------------------------------ placeOrder

export const ORDERS_PAUSED_MESSAGE = 'Online orders are not open yet. Please check back soon, or write to us if you would like to order.'

export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const raw: Record<string, unknown> = isRecord(input) ? input : {}
  // Orders can be paused from Admin > Settings (while payments are not live). This is the real stop: the storefront only hides the buttons.
  if ((await (await getDb()).getSettings()).ordersPaused === true) return { ok: false, error: ORDERS_PAUSED_MESSAGE }
  const errors: FieldErrors = {}
  const email = validateEmailField(errors, raw.email)
  const name = validateName(errors, raw.name)
  const fulfilment: Fulfilment = raw.fulfilment === 'pickup' ? 'pickup' : 'delivery'
  // Pickup has no delivery address: only an optional phone. The stored address is a placeholder built below.
  const pickupPhone = fulfilment === 'pickup' ? validatePickupPhone(errors, raw.address) : undefined
  const address = fulfilment === 'pickup' ? ({ line1: '', city: '', state: '', country: '' } as Address) : validateAddress(errors, raw.address)
  const lines = parseLineInputs(raw.lines, errors)
  const discountCode = parseDiscountCode(errors, raw.discountCode)
  const customerNote = parseOrderNote(errors, raw.note)
  const failed = Object.keys(errors)
  if (failed.length > 0) {
    const only = failed.length === 1 ? errors[failed[0]] : null
    return { ok: false, error: only ?? 'Please check your details and try again.', fieldErrors: errors }
  }
  const origin = parseOrigin(raw.origin)
  if (!origin) return { ok: false, error: 'Checkout is not configured correctly. Please try again later.' }

  const db = await getDb()
  const claimedUser = typeof raw.userId === 'string' && raw.userId ? raw.userId : null
  const userId = claimedUser && (await db.getUser(claimedUser)) ? claimedUser : null

  // The shipping zone comes from the validated address; international orders are rejected here (quoted by email).
  const priced = await quote({ lines, discountCode, email, userId, useCredit: raw.useCredit === true, fulfilment, address: { country: address.country, state: address.state } })
  if (!priced.ok) {
    return { ok: false, error: priced.error, ...(priced.field ? { fieldErrors: { [priced.field]: priced.error } } : {}) }
  }
  if (!(priced.total > 0)) return { ok: false, error: 'This order has no amount to pay online. Please contact support to complete it.' }

  // A pickup order stores the store's pickup point where a delivery address would be, so every screen that prints
  // an address stays valid. Screens check `fulfilment` first and show "Collect from the store" instead.
  const pickupPoint = fulfilment === 'pickup' ? (await db.getSettings()).pickupAddress : ''
  const finalAddress: Address = fulfilment === 'pickup'
    ? { line1: 'Store pickup', ...(pickupPoint ? { line2: pickupPoint } : {}), city: 'Store pickup', state: 'Store pickup', country: 'Nigeria', ...(pickupPhone ? { phone: pickupPhone } : {}) }
    : address
  const id = await db.nextOrderId()
  // A single-use code is held for this order before anything is saved, so two checkouts can never both use it.
  if (priced.discountCode && !(await holdDiscountForOrder(priced.discountCode, id, { email, userId }))) {
    const error = 'That discount code is being used on another order right now. Please try again in a few minutes.'
    return { ok: false, error, fieldErrors: { discountCode: error } }
  }
  const at = nowIso()
  const order: Order = stripUndefined({
    id,
    userId,
    email,
    name,
    lines: priced.lines,
    subtotal: priced.subtotal,
    shipping: priced.shipping,
    discount: priced.discount,
    discountCode: priced.discountCode,
    total: priced.total,
    ...(priced.creditUsed > 0 ? { creditUsed: priced.creditUsed, creditSettled: false } : {}),
    ...(raw.gift === true ? { gift: true } : {}),
    ...(customerNote ? { customerNote } : {}),
    status: 'pending' as const,
    fulfilment,
    address: finalAddress,
    stockDeducted: false,
    history: [{ status: 'pending' as const, at, note: fulfilment === 'pickup' ? 'Order placed (store pickup)' : 'Order placed' }],
    createdAt: at,
    updatedAt: at,
  })
  try {
    await db.saveOrder(order)
  } catch (e) {
    if (priced.discountCode) await db.releaseDiscount(priced.discountCode, id).catch(() => {})
    throw e
  }

  try {
    const payments = await getPayments()
    const init = await payments.initialize({ orderId: id, amount: order.total, email, callbackUrl: `${origin}/api/payments/callback` })
    order.paymentReference = init.reference
    order.updatedAt = nowIso()
    await db.saveOrder(order)
    return { ok: true, orderId: id, checkoutUrl: init.checkoutUrl, creditUsed: priced.creditUsed, total: priced.total }
  } catch (e) {
    console.error(`[checkout] could not start payment for ${id}: ${errorMessage(e)}`)
    // The order can never be paid, so close it quietly (no customer email: they never saw an order).
    try {
      const at2 = nowIso()
      order.status = 'cancelled'
      if (priced.discountCode) await db.releaseDiscount(priced.discountCode, id).catch(() => {})
      order.history.push({ status: 'cancelled', at: at2, note: 'Payment could not be started' })
      order.updatedAt = at2
      await db.saveOrder(order)
    } catch (e2) {
      console.error(`[checkout] could not close failed order ${id}: ${errorMessage(e2)}`)
    }
    return { ok: false, error: 'We could not start your payment. Please try again in a moment.' }
  }
}

// ------------------------------------------------------------------ payment events

/** Apply a payment provider event to the matching order. Idempotent. Unknown references are logged and ignored. */
export async function handlePaymentEvent(e: PaymentEvent): Promise<void> {
  const reference = typeof e?.reference === 'string' ? e.reference.trim() : ''
  if (!reference) {
    console.error('[payments] event ignored: missing reference')
    return
  }
  const db = await getDb()
  const preview = await db.getOrderByReference(reference)
  if (!preview) {
    console.error(`[payments] ${e.type} ignored: no order for reference ${reference}`)
    return
  }

  await withLock(orderLockKey(preview.id), async () => {
    const fresh = await db.getOrder(preview.id) // re-read inside the lock: a racing event may have just finished
    if (!fresh) return
    const order = clone(fresh)
    switch (e.type) {
      case 'charge.success':
        return onChargeSuccess(db, order, e)
      case 'charge.failed':
        return onChargeFailed(db, order)
      case 'refund':
        return onRefund(db, order, e)
      default:
        console.error(`[payments] unknown event type ignored: ${String((e as { type?: unknown }).type)}`)
    }
  })
}

const hasNote = (order: Order, note: string): boolean => order.history.some(h => h.note === note)

async function onChargeSuccess(db: Db, order: Order, e: PaymentEvent): Promise<void> {
  if (order.status !== 'pending' || order.stockDeducted) {
    // Repeat delivery (or already handled): nothing to do. One special case worth flagging for the admin.
    if (order.status === 'cancelled' && !hasNote(order, LATE_PAYMENT_NOTE)) {
      console.error(`[payments] ${order.id}: payment received after cancellation, needs a refund`)
      addNote(order, LATE_PAYMENT_NOTE)
      await db.saveOrder(order)
    }
    return
  }
  const paid = round2(Number(e.amount))
  const expected = round2(order.total)
  if (!Number.isFinite(paid) || Math.abs(paid - expected) > 0.01) {
    console.error(`[payments] ${order.id}: amount mismatch (expected ${expected}, got ${String(e.amount)}). Event ignored.`)
    return
  }
  await markOrderPaid(db, order, { note: 'Payment confirmed' })
}

/**
 * A failed payment closes the still-pending order (quietly: the customer was never charged and saw no order).
 * Only a PENDING order is touched, so duplicates and failures arriving after payment are no-ops. If the provider
 * later reports a success for the same reference, onChargeSuccess flags it for refund (the usual late-payment path).
 * Credit is only restored for settled orders, so a never-paid order has nothing to give back.
 */
async function onChargeFailed(db: Db, order: Order): Promise<void> {
  if (order.status !== 'pending') return
  await transitionOrder(db, order, 'cancelled', { note: PAYMENT_FAILED_NOTE }, { silent: true })
}

async function onRefund(db: Db, order: Order, e: PaymentEvent): Promise<void> {
  if (!PAID_STATUSES.includes(order.status)) {
    if (order.status === 'cancelled' && wasEverPaid(order) && !hasNote(order, REFUND_NOTE)) {
      addNote(order, REFUND_NOTE)
      await db.saveOrder(order)
    }
    return // pending (never paid) or already refunded: nothing to do
  }
  const amount = round2(Number(e.amount))
  if (amount > 0 && amount + 0.01 < round2(order.total)) {
    const note = `Partial refund of ${formatNaira(amount)} reported by the payment provider`
    if (!hasNote(order, note)) {
      addNote(order, note)
      await db.saveOrder(order)
    }
    return
  }
  await transitionOrder(db, order, 'refunded', { note: 'Refund processed by the payment provider' })
}

/**
 * Callback-page entry point: ask the provider whether `reference` was paid, apply the result (same code
 * path as the webhook), and return the up-to-date order (or null for an unknown reference).
 * A provider hiccup is logged and the order is returned as-is; the webhook will complete it later.
 */
export async function confirmPaymentByReference(reference: string): Promise<Order | null> {
  const ref = typeof reference === 'string' ? reference.trim() : ''
  if (!ref || ref.length > 200) return null
  const db = await getDb()
  const order = await db.getOrderByReference(ref)
  if (!order) return null

  if (order.status === 'pending') {
    try {
      const result = await (await getPayments()).verify(ref)
      if (result.status === 'success') await handlePaymentEvent({ type: 'charge.success', reference: ref, amount: result.amount })
      else if (result.status === 'failed') await handlePaymentEvent({ type: 'charge.failed', reference: ref, amount: result.amount })
      // 'abandoned': leave it pending
    } catch (e) {
      console.error(`[payments] verify failed for ${order.id}: ${errorMessage(e)}`)
    }
  }
  return db.getOrderByReference(ref)
}
