// Order lifecycle: allowed status transitions, the "payment succeeded" side effects, and stock restore.
//
//   pending -> paid | cancelled
//   paid -> processing | cancelled | refunded
//   processing -> shipped | ready | cancelled | refunded     (shipped = delivery orders, ready = store-pickup orders)
//   ready -> delivered | cancelled | refunded                (delivered = collected, for a pickup order)
//   shipped -> delivered | refunded
//   delivered -> refunded            (cancelled and refunded are final)
//
// Every mutation of an order runs under a per-order lock (see lock.ts) on a CLONE of what the Db returned.
import { getDb } from '@/lib/services'
import type { Db } from '@/lib/services'
import { trySendEmail } from '@/lib/emails/send'
import type { EmailKind, Fulfilment, Order, OrderLine, OrderStatus, StoreSettings } from '@/lib/types'
import { formatNaira } from '@/lib/emails/format'
import { restoreOrderCredit, userCreditLockKey } from './credit'
import { hasPaidBefore } from './customers'
import { defer } from './defer'
import { orderLockKey, withLock } from './lock'
import { rewardReferralOnFirstOrder } from './referrals'
import { notifyRestock } from './stock-alerts'
import { ALL_STATUSES, LOW_STOCK_THRESHOLD, clone, errorMessage, isValidEmail, normalizeEmail, nowIso, round2, wasEverPaid } from './util'
import { cleanText } from './validation'

export const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending: ['paid', 'cancelled'],
  paid: ['processing', 'cancelled', 'refunded'],
  processing: ['shipped', 'ready', 'cancelled', 'refunded'],
  ready: ['delivered', 'cancelled', 'refunded'],
  shipped: ['delivered', 'refunded'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
}

/** 'ready' only makes sense for store pickup and 'shipped' only for delivery: the other fulfilment never takes that step. */
const fitsFulfilment = (to: OrderStatus, fulfilment: Fulfilment = 'delivery'): boolean => !((to === 'ready' && fulfilment !== 'pickup') || (to === 'shipped' && fulfilment === 'pickup'))

export const allowedTransitions = (from: OrderStatus, fulfilment: Fulfilment = 'delivery'): OrderStatus[] => (ORDER_TRANSITIONS[from] ?? []).filter(to => fitsFulfilment(to, fulfilment))
export const canTransition = (from: OrderStatus, to: OrderStatus, fulfilment: Fulfilment = 'delivery'): boolean => allowedTransitions(from, fulfilment).includes(to)

/** Where and when to collect, for the emails sent to a pickup customer. Empty for delivery orders. */
export const pickupEmailData = (order: Pick<Order, 'fulfilment'>, settings: Pick<StoreSettings, 'pickupAddress' | 'pickupHours'>): Record<string, unknown> =>
  order.fulfilment === 'pickup' ? { pickupAddress: settings.pickupAddress, pickupHours: settings.pickupHours } : {}

export type SetStatusOptions = { trackingNumber?: string; carrier?: string; note?: string }
export type SetStatusResult = { ok: true; order: Order } | { ok: false; error: string }

/** Append a note to the order timeline without changing its status. Caller saves. */
export function addNote(order: Order, note: string): void {
  const at = nowIso()
  order.history.push({ status: order.status, at, note })
  order.updatedAt = at
}

// ------------------------------------------------------------------ public API

/**
 * Move an order to a new status. Validates the transition, appends a history entry, restores stock on
 * cancel/refund (only if it was deducted), and emails the customer on shipped / delivered / cancelled
 * (a refund sends the cancellation template in its "refunded" wording). After calling this from an admin
 * action, call revalidatePath('/', 'layout') if stock may have changed (cancel/refund).
 */
export async function setOrderStatus(id: string, status: OrderStatus, opts: SetStatusOptions = {}): Promise<SetStatusResult> {
  if (typeof id !== 'string' || !id.trim()) return { ok: false, error: 'Order not found.' }
  if (!ALL_STATUSES.includes(status)) return { ok: false, error: 'Unknown order status.' }
  const cleaned = cleanOptions(opts)
  if (!cleaned.ok) return cleaned

  return withLock(orderLockKey(id), async () => {
    const db = await getDb()
    const found = await db.getOrder(id)
    if (!found) return { ok: false, error: 'Order not found.' }
    return transitionOrder(db, clone(found), status, cleaned.value)
  })
}

// ------------------------------------------------------------------ internals shared with checkout.ts

/** Perform a validated transition on `order` (a clone). The CALLER must hold the order lock. */
export async function transitionOrder(
  db: Db,
  order: Order,
  status: OrderStatus,
  opts: SetStatusOptions = {},
  internal: { silent?: boolean } = {},
): Promise<SetStatusResult> {
  if (order.status === status) return { ok: false, error: `Order ${order.id} is already ${status}.` }
  if (!canTransition(order.status, status, order.fulfilment)) {
    if (status === 'ready' && order.fulfilment !== 'pickup') return { ok: false, error: 'Only store-pickup orders can be marked ready. Mark this delivery order as shipped instead.' }
    if (status === 'shipped' && order.fulfilment === 'pickup') return { ok: false, error: 'This is a store-pickup order. Mark it ready for collection instead of shipped.' }
    return { ok: false, error: `An order that is ${order.status} cannot be changed to ${status}.` }
  }

  if (status === 'paid') {
    // Manual "mark as paid" (e.g. bank transfer): same side effects as a confirmed payment.
    return { ok: true, order: await markOrderPaid(db, order, { note: opts.note || 'Marked as paid by an admin' }) }
  }

  const wasPaid = wasEverPaid(order)
  const notes: string[] = opts.note ? [opts.note] : []
  // A never-paid order gives its single-use code back so the customer (or anyone) can use it again.
  if (status === 'cancelled' && !wasPaid && order.discountCode) {
    await db.releaseDiscount(order.discountCode, order.id).catch(e => console.error(`[orders] could not release discount for ${order.id}: ${errorMessage(e)}`))
  }

  let restockedSlugs: string[] = []
  if (status === 'cancelled' || status === 'refunded') {
    const hadStock = order.stockDeducted
    const problems = await restoreStock(db, order)
    if (problems.length) notes.push(`Stock could not be restored for: ${problems.join('; ')}. Check inventory.`)
    if (hadStock) restockedSlugs = [...new Set(order.lines.map(l => l.slug))]
    try {
      const creditNote = await restoreOrderCredit(db, order) // only if the credit was actually deducted
      if (creditNote) notes.push(creditNote)
    } catch (e) {
      notes.push('Referral credit could not be restored automatically. Check the customer account.')
      console.error(`[orders] credit restore failed for ${order.id}: ${errorMessage(e)}`)
    }
  }
  if (status === 'shipped') {
    if (opts.trackingNumber) order.trackingNumber = opts.trackingNumber
    if (opts.carrier) order.carrier = opts.carrier
  }

  const at = nowIso()
  order.status = status
  order.history.push(notes.length ? { status, at, note: notes.join(' | ') } : { status, at })
  order.updatedAt = at
  const saved = await db.saveOrder(order)

  const mail = internal.silent ? null : statusEmail(status, saved, wasPaid)
  if (mail) {
    const extra = pickupEmailData(saved, await db.getSettings().catch(() => null) ?? { pickupAddress: '', pickupHours: '' })
    await defer(`${mail.kind}:${saved.id}`, () => trySendEmail(mail.kind, saved.email, { ...mail.data, ...extra }))
  }
  // Stock went back up: tell anyone waiting for these products.
  for (const slug of restockedSlugs) await defer(`restock:${slug}`, () => notifyRestock(slug))
  return { ok: true, order: saved }
}

function statusEmail(status: OrderStatus, order: Order, wasPaid: boolean): { kind: EmailKind; data: Record<string, unknown> } | null {
  switch (status) {
    case 'ready':
      return { kind: 'order-ready', data: { order } }
    case 'shipped':
      return { kind: 'order-shipped', data: { order } }
    case 'delivered':
      return { kind: 'order-delivered', data: { order } }
    case 'cancelled':
      return { kind: 'order-cancelled', data: { order, wasPaid } }
    case 'refunded':
      return { kind: 'order-cancelled', data: { order, refunded: true, wasPaid: true } }
    default:
      return null
  }
}

/** Put deducted stock back. No-op unless the order actually deducted stock. Returns human-readable problems. */
export async function restoreStock(db: Db, order: Order): Promise<string[]> {
  if (!order.stockDeducted) return []
  const problems: string[] = []
  for (const line of order.lines) {
    try {
      await db.adjustStock(line.slug, line.qty)
    } catch (e) {
      problems.push(`${line.name} (${errorMessage(e)})`)
    }
  }
  order.stockDeducted = false // never restore twice, even if some lines failed (those are in the note)
  return problems
}

type LowItem = { slug: string; name: string; stock: number }
type StockResult = { deducted: boolean; low: LowItem[]; failed: OrderLine[]; issues: string[] }

/**
 * Deduct stock for every line, all-or-nothing: if any line cannot be deducted (stock ran out between
 * checkout and payment) everything already taken is put back so `stockDeducted` stays truthful, and the
 * problem is reported for the admin. Never throws.
 */
async function deductStock(db: Db, order: Order): Promise<StockResult> {
  const done: { line: OrderLine; left: number | null }[] = []
  const failed: OrderLine[] = []
  const issues: string[] = []
  for (const line of order.lines) {
    try {
      done.push({ line, left: await db.adjustStock(line.slug, -line.qty) })
    } catch (e) {
      failed.push(line)
      issues.push(`${line.name} x${line.qty}: ${errorMessage(e) === 'INSUFFICIENT_STOCK' ? 'not enough stock' : errorMessage(e)}`)
    }
  }
  if (failed.length) {
    for (const { line } of done) {
      try {
        await db.adjustStock(line.slug, line.qty)
      } catch (e) {
        issues.push(`could not undo the deduction for ${line.name}: ${errorMessage(e)}`)
      }
    }
    return { deducted: false, low: [], failed, issues }
  }
  const lowest = new Map<string, LowItem>() // same product on several lines: keep the final (lowest) level
  for (const { line, left } of done) {
    if (left !== null && left <= LOW_STOCK_THRESHOLD) lowest.set(line.slug, { slug: line.slug, name: line.name, stock: left })
  }
  return { deducted: true, low: [...lowest.values()], failed: [], issues: [] }
}

/**
 * Everything that happens when an order becomes paid. `order` is a clone of a PENDING order and the caller
 * holds the order lock. Order of operations:
 *   1. claim: save status=paid first, so any duplicate event sees "paid" and stops (idempotency)
 *   2. deduct stock (all-or-nothing; shortfalls are noted on the order and emailed to the admin)
 *   3. redeem the discount code
 *   4. clear the user's first-order cue and pay the referral reward on their first paid order
 *   5. email: order-confirmed to the customer, low-stock/stock-issue to settings.supportEmail (after the response)
 * Steps 2 to 5 never throw: the money is taken, so problems become order notes + console errors for review.
 */
export async function markOrderPaid(db: Db, order: Order, opts: { note?: string } = {}): Promise<Order> {
  if (order.status !== 'pending') return order
  const settings = await db.getSettings()
  const isFirstPaidOrder = !(await hasPaidBefore(db, { userId: order.userId, emails: [order.email] }, order.id))

  const at = nowIso()
  order.status = 'paid'
  order.history.push({ status: 'paid', at, note: opts.note ?? 'Payment confirmed' })
  order.updatedAt = at
  // 1. claim (the only step allowed to throw). Atomic in the database: if a webhook and a callback race on two server
  //    instances, exactly one gets true and does the work below; the other returns the stored order untouched.
  if (!(await db.claimPendingOrder(order))) return (await db.getOrder(order.id)) ?? order

  let stock: StockResult = { deducted: false, low: [], failed: [], issues: [] }
  try {
    if (!order.stockDeducted) {
      stock = await deductStock(db, order) // 2
      if (stock.deducted) order.stockDeducted = true
      else addNote(order, `Stock was NOT deducted: ${stock.issues.join('; ')}. Review this order before fulfilling it.`)
    }
  } catch (e) {
    console.error(`[orders] stock deduction crashed for ${order.id}: ${errorMessage(e)}`)
    addNote(order, 'Stock deduction failed unexpectedly. Check inventory and adjust manually.')
  }

  if (order.discountCode) {
    try {
      const discount = await db.getDiscount(order.discountCode) // 3
      if (discount?.singleUse) {
        // Atomic: normally this order already holds the code from checkout, so this just spends it.
        const outcome = await db.redeemDiscount(discount.code, order.id)
        if (outcome === 'taken') addNote(order, `Discount code ${discount.code} had already been redeemed by another order. Review.`)
        else if (outcome === 'missing') addNote(order, `Discount code ${discount.code} no longer exists, so it could not be marked as used. Check it manually.`)
      }
    } catch (e) {
      console.error(`[orders] could not redeem discount for ${order.id}: ${errorMessage(e)}`)
      addNote(order, `Could not mark discount ${order.discountCode} as redeemed. Check it manually.`)
    }
  }

  if (order.userId) {
    const userId = order.userId
    try {
      // The user lock serialises balance writes for this customer (two orders settling at once, a restore, ...).
      await withLock(userCreditLockKey(userId), async () => {
        const user = await db.getUser(userId) // 4
        if (!user) return
        const buyer = clone(user)
        let changed = false
        let settleCredit = false
        const used = round2(Number(order.creditUsed) || 0)
        if (used > 0 && !order.creditSettled) {
          // Spend the referral credit this order was discounted with (once). Never below zero: if the balance
          // shrank since checkout the shortfall is flagged for the admin instead of going negative.
          const balance = Math.max(0, Number(buyer.rewardCredit) || 0)
          const take = Math.min(used, balance)
          buyer.rewardCredit = round2(balance - take)
          if (take < used) addNote(order, `Referral credit balance was short at payment: deducted ${formatNaira(take)} of ${formatNaira(used)}. Review.`)
          settleCredit = true
          changed = true
        }
        if (buyer.firstOrderDiscountAvailable) {
          buyer.firstOrderDiscountAvailable = false
          changed = true
        }
        if (await rewardReferralOnFirstOrder(db, order, buyer, isFirstPaidOrder)) changed = true
        if (changed) await db.saveUser(buyer)
        if (settleCredit) order.creditSettled = true // only once the deduction is saved
      })
    } catch (e) {
      console.error(`[orders] user/referral update failed for ${order.id}: ${errorMessage(e)}`)
      addNote(order, 'Could not update the customer account or referral reward. Check it manually.')
    }
  }

  const saved = await db.saveOrder(order)

  const supportEmail = normalizeEmail(settings.supportEmail)
  await defer(`order-paid:${saved.id}`, async () => {
    const pickup = pickupEmailData(saved, settings)
    await trySendEmail('order-confirmed', saved.email, { order: saved, ...pickup }) // 5
    if (isValidEmail(supportEmail)) await trySendEmail('admin-new-order', supportEmail, { order: saved, ...pickup }) // tell the store a paid order is waiting
    else console.warn('[orders] new-order notice not sent: settings.supportEmail is not a valid email')
    if (stock.low.length === 0 && stock.failed.length === 0) return
    if (!isValidEmail(supportEmail)) {
      console.warn('[orders] low-stock alert not sent: settings.supportEmail is not a valid email')
      return
    }
    let items: LowItem[] = stock.low
    if (stock.failed.length) {
      const fresh = await Promise.all(stock.failed.map(async l => ({ l, p: await db.getProduct(l.slug).catch(() => null) })))
      items = fresh.filter(({ p }) => typeof p?.stock === 'number').map(({ l, p }) => ({ slug: l.slug, name: l.name, stock: p!.stock as number }))
    }
    await trySendEmail('low-stock', supportEmail, { items, orderId: saved.id, ...(stock.issues.length ? { issues: stock.issues } : {}) })
  })
  return saved
}

// ------------------------------------------------------------------ option validation

function cleanOptions(opts: SetStatusOptions | undefined): { ok: true; value: SetStatusOptions } | { ok: false; error: string } {
  const value: SetStatusOptions = {}
  const take = (key: keyof SetStatusOptions, label: string, max: number, markup: boolean): string | null => {
    const raw = opts?.[key]
    if (raw === undefined || raw === null || raw === '') return null
    if (typeof raw !== 'string') return `${label} is not valid.`
    const v = cleanText(raw)
    if (!v) return null
    if (v.length > max) return `${label} must be ${max} characters or fewer.`
    if (markup && /[<>]/.test(v)) return `${label} contains invalid characters.`
    value[key] = v
    return null
  }
  const error = take('trackingNumber', 'Tracking number', 100, true) ?? take('carrier', 'Carrier', 60, true) ?? take('note', 'Note', 500, false)
  return error ? { ok: false, error } : { ok: true, value }
}
