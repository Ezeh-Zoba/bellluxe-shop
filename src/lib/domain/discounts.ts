// Discount code rules. Pure validation: redemption (marking a code used) happens when payment succeeds.
import { getDb } from '@/lib/services'
import type { Db } from '@/lib/services'
import type { Discount } from '@/lib/types'
import { DISCOUNT_HOLD_MS } from '@/lib/services/db/discount-rules'
import { hasPaidBefore } from './customers'
import { normalizeEmail } from './util'

export type DiscountContext = { email?: string; userId?: string | null }
export type DiscountValidation = { ok: true; discount: Discount } | { ok: false; error: string }

const fail = (error: string): DiscountValidation => ({ ok: false, error })

const HELD = 'That discount code is being used on another order right now. Please try again in a few minutes.'

/**
 * Is a single-use code currently held by someone ELSE's unpaid order? A hold by the same customer (they came back
 * from a failed payment), by an order that is no longer pending, or one past its time limit does not count.
 */
async function heldByOther(db: Db, d: Discount, ctx: DiscountContext): Promise<boolean> {
  if (!d.singleUse || d.redeemed || !d.reservedBy || !d.reservedAt) return false
  const age = Date.now() - Date.parse(d.reservedAt)
  if (!(age >= 0 && age < DISCOUNT_HOLD_MS)) return false
  const holder = await db.getOrder(d.reservedBy)
  if (!holder || holder.status !== 'pending') return false
  const email = normalizeEmail(ctx.email)
  return !((ctx.userId && holder.userId === ctx.userId) || (email && normalizeEmail(holder.email) === email))
}

/**
 * Called by placeOrder: hold a single-use code for `orderId` so no other checkout can use it while this one is
 * being paid. Atomic in the database. Returns false when someone else holds it. Codes that can be reused
 * (not single-use) need no hold.
 */
export async function holdDiscountForOrder(code: string, orderId: string, ctx: DiscountContext): Promise<boolean> {
  const db = await getDb()
  const d = await db.getDiscount(code)
  if (!d?.singleUse) return true
  if (await db.reserveDiscount(d.code, orderId)) return true
  if (!(await heldByOther(db, d, ctx)) && d.reservedBy && !d.redeemed) {
    // Held by this customer's own earlier unpaid order, or a stale one: take it over.
    await db.releaseDiscount(d.code, d.reservedBy)
    return db.reserveDiscount(d.code, orderId)
  }
  return false
}

/**
 * A code is usable when it exists, is not redeemed or expired, matches its email lock (if any), and,
 * for first-order-only codes, the customer (by account or email) has never paid for an order.
 * Error messages are safe to show to shoppers.
 */
export async function validateDiscount(code: string, ctx: DiscountContext = {}): Promise<DiscountValidation> {
  const entered = typeof code === 'string' ? code.trim() : ''
  if (!entered) return fail('Enter a discount code.')
  if (entered.length > 40) return fail('That discount code is not valid.')

  const db = await getDb()
  // Newsletter codes are uppercase, but admins may create mixed-case codes by hand: try both.
  let discount: Discount | null = await db.getDiscount(entered)
  if (!discount && entered !== entered.toUpperCase()) discount = await db.getDiscount(entered.toUpperCase())
  if (!discount) return fail('That discount code is not valid.')

  if (discount.type === 'percent' ? !(discount.value > 0 && discount.value <= 100) : !(discount.value > 0)) {
    return fail('That discount code is not valid.')
  }
  if (discount.redeemed) return fail('That discount code has already been used.')
  if (await heldByOther(db, discount, { email: ctx.email, userId: ctx.userId })) return fail(HELD)
  if (discount.expiresAt) {
    const expires = Date.parse(discount.expiresAt)
    if (Number.isFinite(expires) && expires < Date.now()) return fail('That discount code has expired.')
  }

  // Who is asking? Checkout email and/or the signed-in account's email.
  const emails = new Set<string>()
  const given = normalizeEmail(ctx.email)
  if (given) emails.add(given)
  if (ctx.userId) {
    const user = await db.getUser(ctx.userId)
    if (user) emails.add(normalizeEmail(user.email))
  }

  if (discount.email) {
    if (emails.size === 0) return fail('Enter your email address to use this code.')
    if (!emails.has(normalizeEmail(discount.email))) return fail('That discount code is linked to a different email address.')
  }

  if (discount.firstOrderOnly) {
    if (emails.size === 0 && !ctx.userId) return fail('Enter your email address to use this code.')
    if (await hasPaidBefore(db, { userId: ctx.userId, emails: [...emails] })) {
      return fail('That discount code is only valid on your first order.')
    }
  }

  return { ok: true, discount }
}

/** Amount taken off a subtotal by a validated discount (never more than the subtotal). */
export function discountAmount(discount: Discount, subtotal: number): number {
  const raw = discount.type === 'percent' ? (subtotal * discount.value) / 100 : discount.value
  const rounded = Math.round((raw + Number.EPSILON) * 100) / 100
  return Math.max(0, Math.min(rounded, subtotal))
}
