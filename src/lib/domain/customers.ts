// Customer lookups shared by discount and referral rules.
import type { Db } from '@/lib/services'
import type { Order } from '@/lib/types'
import { normalizeEmail, wasEverPaid } from './util'

/**
 * All orders placed by a customer, matched by account id and/or any of the given emails
 * (guest orders carry only an email). The Db has no email filter, so this filters in memory;
 * if listOrders() gets expensive on Firestore, add an indexed email query to the adapter.
 */
export async function ordersForCustomer(db: Db, who: { userId?: string | null; emails?: string[] }): Promise<Order[]> {
  const emails = new Set((who.emails ?? []).map(normalizeEmail).filter(Boolean))
  if (!who.userId && emails.size === 0) return []
  const all = await db.listOrders()
  return all.filter(o => (who.userId && o.userId === who.userId) || emails.has(normalizeEmail(o.email)))
}

/** Has this customer paid for any order before (excluding `exceptOrderId`)? */
export async function hasPaidBefore(db: Db, who: { userId?: string | null; emails?: string[] }, exceptOrderId?: string): Promise<boolean> {
  const orders = await ordersForCustomer(db, who)
  return orders.some(o => o.id !== exceptOrderId && wasEverPaid(o))
}
