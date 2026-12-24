// Single-use discount codes: the rules for holding, releasing and redeeming one. Both database adapters call
// these inside their own atomic step (mock: serialised write; Firestore: a transaction), so a code can never be
// handed to two orders even when two server instances race.
import type { Discount } from '../../types'

/** How long an unpaid order may hold a single-use code. Matches the abandoned-order sweep (45 min) with some slack. */
export const DISCOUNT_HOLD_MS = 60 * 60 * 1000

const clearHold = (d: Discount): Discount => {
  const { reservedBy: _b, reservedAt: _a, ...rest } = d
  return rest
}

/** Hold the code for `orderId`. `next` is what to store (null = unchanged); `ok` says whether the order may use it. */
export function reserveRule(d: Discount | null, orderId: string, now: number, ttlMs = DISCOUNT_HOLD_MS): { ok: boolean; next: Discount | null } {
  if (!d) return { ok: false, next: null }
  if (d.redeemed) return { ok: d.redeemedByOrder === orderId, next: null }
  const holder = d.reservedBy
  const age = d.reservedAt ? now - Date.parse(d.reservedAt) : Infinity
  if (holder && holder !== orderId && Number.isFinite(age) && age >= 0 && age < ttlMs) return { ok: false, next: null }
  return { ok: true, next: { ...d, reservedBy: orderId, reservedAt: new Date(now).toISOString() } }
}

/** Give the hold back (order cancelled or payment failed). Only the holder can release, and never a redeemed code. */
export function releaseRule(d: Discount | null, orderId: string): Discount | null {
  if (!d || d.redeemed || d.reservedBy !== orderId) return null
  return clearHold(d)
}

/** Payment succeeded: spend the code. Idempotent for the same order; 'taken' if another order already spent it. */
export function redeemRule(d: Discount | null, orderId: string): { result: 'redeemed' | 'taken' | 'missing'; next: Discount | null } {
  if (!d) return { result: 'missing', next: null }
  if (d.redeemed) return { result: d.redeemedByOrder === orderId ? 'redeemed' : 'taken', next: null }
  return { result: 'redeemed', next: { ...clearHold(d), redeemed: true, redeemedByOrder: orderId } }
}
