// Referral credit (User.rewardCredit, whole naira) spent at checkout.
//
// Lifecycle of Order.creditUsed:
//   quote/placeOrder   credit is only RESERVED on the order (the total is reduced); the balance is untouched
//   order becomes paid the balance is deducted once (guarded by Order.creditSettled)
//   cancel / refund    a settled deduction is put back once; a never-paid order never touched the balance
//
// All balance writes go through withLock(userCreditLockKey) + a fresh re-read, so two orders settling for the
// same user can never lose each other's update.
import type { Db } from '@/lib/services'
import type { Order } from '@/lib/types'
import { formatNaira } from '@/lib/emails/format'
import { clone, round2 } from './util'
import { withLock } from './lock'

/** Paystack cannot charge 0, so an order always keeps at least this much payable after credit. */
export const MIN_PAYABLE = 100

export const userCreditLockKey = (userId: string): string => `user-credit:${userId}`

/** Credit a signed-in user may spend on an order whose pre-credit total is `payable`. */
export function creditCap(balance: unknown, payable: number): number {
  const b = round2(Number(balance))
  if (!Number.isFinite(b) || b <= 0) return 0
  return Math.max(0, round2(Math.min(b, payable - MIN_PAYABLE)))
}

export type CreditChange = { ok: true; applied: number } | { ok: false; error: string }

/** Add `amount` back to a user's balance (restore). Returns what was applied. */
export async function addCredit(db: Db, userId: string, amount: number): Promise<CreditChange> {
  const want = round2(amount)
  if (!(want > 0)) return { ok: true, applied: 0 }
  return withLock(userCreditLockKey(userId), async (): Promise<CreditChange> => {
    const user = await db.getUser(userId)
    if (!user) return { ok: false, error: 'The customer account no longer exists.' }
    await db.saveUser({ ...clone(user), rewardCredit: round2((user.rewardCredit ?? 0) + want) })
    return { ok: true, applied: want }
  })
}

/**
 * Take back credit that an order spent, once. Caller holds the ORDER lock and saves the order afterwards.
 * No-op when nothing was ever deducted (creditSettled falsy). Returns a note for the order history, or null.
 */
export async function restoreOrderCredit(db: Db, order: Order): Promise<string | null> {
  const used = round2(Number(order.creditUsed) || 0)
  if (!order.creditSettled || used <= 0) return null
  if (!order.userId) {
    order.creditSettled = false
    return null
  }
  const res = await addCredit(db, order.userId, used)
  if (!res.ok) return `Referral credit of ${formatNaira(used)} could NOT be restored: ${res.error} Restore it manually.`
  order.creditSettled = false // never restore twice
  return `Referral credit of ${formatNaira(used)} restored to the customer`
}
