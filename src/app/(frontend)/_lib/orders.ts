// Order list helpers for the account area.
import { maybeSweep } from '@/lib/domain'
import type { Db } from '@/lib/services'
import type { Order } from '@/lib/types'

/** Cancelled without ever being paid: checkout was started and abandoned (or the payment failed). */
export const isAbandoned = (o: Order): boolean => o.status === 'cancelled' && !o.history.some(h => h.status === 'paid')

/**
 * The customer's orders, newest first. Runs the abandoned-order sweep first (cheap, throttled by the domain),
 * so a stale pending checkout is already cancelled by the time it is listed. A failed sweep never blocks the page.
 */
export async function loadAccountOrders(db: Db, userId: string): Promise<{ all: Order[]; visible: Order[]; abandoned: number }> {
  try { await maybeSweep() } catch (err) { console.error('[account] abandoned-order sweep failed', err) }
  const all = (await db.listOrders({ userId })).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const visible = all.filter(o => !isAbandoned(o))
  return { all, visible, abandoned: all.length - visible.length }
}
