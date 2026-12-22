// Which discount codes can this signed-in customer actually use right now?
import type { Db } from '@/lib/services'
import type { Discount, User } from '@/lib/types'

/** Unredeemed, unexpired codes locked to the customer's email (newsletter welcome code, referral rewards, gifts). */
export async function usableCodesFor(db: Db, user: Pick<User, 'email'>): Promise<Discount[]> {
  const email = user.email.toLowerCase()
  const [all, subscriber] = await Promise.all([db.listDiscounts(), db.getSubscriber(user.email)])
  const linked = subscriber?.discountCode ? await db.getDiscount(subscriber.discountCode) : null
  const now = Date.now()
  return [...all, ...(linked ? [linked] : [])]
    .filter((d, i, list) => list.findIndex(x => x.code === d.code) === i)
    .filter(d => !d.redeemed && d.email?.toLowerCase() === email && (!d.expiresAt || Date.parse(d.expiresAt) > now))
}

/** The first-order welcome code from the newsletter, if there is one. */
export const welcomeCode = (codes: Discount[]): Discount | null => codes.find(d => d.source === 'newsletter') ?? null
