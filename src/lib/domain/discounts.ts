// Discount code rules. Pure validation: redemption (marking a code used) happens when payment succeeds.
import { getDb } from '@/lib/services'
import type { Discount } from '@/lib/types'
import { hasPaidBefore } from './customers'
import { normalizeEmail } from './util'

export type DiscountContext = { email?: string; userId?: string | null }
export type DiscountValidation = { ok: true; discount: Discount } | { ok: false; error: string }

const fail = (error: string): DiscountValidation => ({ ok: false, error })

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
