// Abandoned checkouts: an order is created as `pending` before the shopper pays. If they never finish, it would
// sit in the admin list forever, so stale never-paid orders are cancelled (history note "Abandoned", no customer
// email: they never completed anything). Nothing is deducted for a pending order, so there is no stock to
// restore; referral credit is only deducted when an order is PAID, so there is nothing to give back either
// (the restore path in transitionOrder still runs and is a no-op for these).
//
// Safety net: before cancelling an order that has a payment reference, the provider is asked once. If the
// shopper actually paid and the webhook is just late, the payment is applied instead of cancelling.
import { getDb, getPayments } from '@/lib/services'
import { handlePaymentEvent } from './checkout'
import { orderLockKey, withLock } from './lock'
import { transitionOrder } from './orders'
import { clone, errorMessage } from './util'

export const ABANDONED_NOTE = 'Abandoned'
const MAX_PER_RUN = 100

/** Cancel never-paid `pending` orders older than `maxAgeMinutes`. Idempotent. Returns how many were cancelled. */
export async function sweepAbandonedOrders(maxAgeMinutes = 45): Promise<number> {
  const minutes = Number.isFinite(maxAgeMinutes) && maxAgeMinutes > 0 ? maxAgeMinutes : 45
  const cutoff = Date.now() - minutes * 60_000
  const db = await getDb()
  const stale = (await db.listOrders({ status: 'pending' }))
    .filter(o => o.status === 'pending' && Date.parse(o.createdAt) < cutoff && !o.history.some(h => h.status === 'paid'))
    .slice(0, MAX_PER_RUN)

  let cancelled = 0
  for (const candidate of stale) {
    try {
      if (candidate.paymentReference) {
        try {
          const check = await (await getPayments()).verify(candidate.paymentReference)
          if (check.status === 'success') {
            // Paid after all (late webhook): settle it, do not cancel.
            await handlePaymentEvent({ type: 'charge.success', reference: candidate.paymentReference, amount: check.amount })
            continue
          }
        } catch (e) {
          console.error(`[sweep] could not verify ${candidate.id}, leaving it for the next run: ${errorMessage(e)}`)
          continue
        }
      }
      const done = await withLock(orderLockKey(candidate.id), async () => {
        const fresh = await db.getOrder(candidate.id) // re-read inside the lock: a payment may have just landed
        if (!fresh || fresh.status !== 'pending') return false
        const res = await transitionOrder(db, clone(fresh), 'cancelled', { note: ABANDONED_NOTE }, { silent: true })
        return res.ok
      })
      if (done) cancelled++
    } catch (e) {
      console.error(`[sweep] ${candidate.id} failed: ${errorMessage(e)}`)
    }
  }
  return cancelled
}

const SWEEP_EVERY_MS = 5 * 60_000
const g = globalThis as typeof globalThis & { __blLastSweep?: number }

/**
 * Cheap hook for list pages: runs sweepAbandonedOrders at most once per 5 minutes per server process.
 * Never throws. Returns how many orders it cancelled (0 when throttled).
 */
export async function maybeSweep(): Promise<number> {
  const now = Date.now()
  if (g.__blLastSweep && now - g.__blLastSweep < SWEEP_EVERY_MS) return 0
  g.__blLastSweep = now
  try {
    return await sweepAbandonedOrders()
  } catch (e) {
    console.error(`[sweep] failed: ${errorMessage(e)}`)
    return 0
  }
}
