// Referral programme: a new user can sign up with someone's referral code; when that new user pays for
// their FIRST order, both people are credited settings.referralReward (naira credit on User.rewardCredit).
// Self-referral and duplicate referrals are ignored. All rules live here; the Db only stores records.
import { getDb } from '@/lib/services'
import type { Db } from '@/lib/services'
import type { Order, Referral, User } from '@/lib/types'
import { clone, errorMessage, newId, nowIso, siteUrl } from './util'

/**
 * Record that `newUser` signed up using `referralCode`. Silent no-op when the code is unknown, is the
 * user's own, or the user is already referred. Reward is NOT paid here; it is paid on their first paid order.
 */
export async function applyReferralOnSignup(newUser: User, referralCode?: string): Promise<void> {
  const entered = typeof referralCode === 'string' ? referralCode.trim() : ''
  if (!entered || !newUser?.id) return
  try {
    const db = await getDb()
    const referrer = (await db.getUserByReferralCode(entered)) ?? (entered !== entered.toUpperCase() ? await db.getUserByReferralCode(entered.toUpperCase()) : null)
    if (!referrer) return
    if (referrer.id === newUser.id || referrer.email.toLowerCase() === newUser.email.toLowerCase()) return // self-referral

    const fresh = (await db.getUser(newUser.id)) ?? newUser
    if (fresh.referredBy) return // already referred: first referrer wins
    const existing = (await db.listReferrals()).find(r => r.referredUserId === fresh.id)
    if (existing) return

    await db.saveUser({ ...clone(fresh), referredBy: referrer.referralCode })
    await db.saveReferral({
      id: newId('ref'),
      referrerId: referrer.id,
      referredUserId: fresh.id,
      rewarded: false,
      rewardAmount: 0,
      createdAt: nowIso(),
    })
  } catch (e) {
    // Never let a referral problem break sign-up.
    console.error(`[referrals] could not apply referral: ${errorMessage(e)}`)
  }
}

export type ReferralSummary = { code: string; link: string; referred: number; rewarded: number; credit: number }

export async function getReferralSummary(userId: string): Promise<ReferralSummary> {
  const db = await getDb()
  const user = await db.getUser(userId)
  const base = siteUrl()
  if (!user) return { code: '', link: `${base}/signup`, referred: 0, rewarded: 0, credit: 0 }
  const mine = (await db.listReferrals()).filter(r => r.referrerId === user.id)
  return {
    code: user.referralCode,
    link: `${base}/signup?ref=${encodeURIComponent(user.referralCode)}`,
    referred: mine.length,
    rewarded: mine.filter(r => r.rewarded).length,
    credit: user.rewardCredit ?? 0,
  }
}

/**
 * Called when `order` has just been paid. If the buyer was referred and this is their first paid order,
 * credit both sides and mark the Referral rewarded. Mutates `buyer.rewardCredit` (the CALLER saves the
 * buyer); the referrer and the Referral record are saved here. Idempotent via Referral.rewarded.
 * Returns true when a reward was paid.
 */
export async function rewardReferralOnFirstOrder(db: Db, order: Order, buyer: User, isFirstPaidOrder: boolean): Promise<boolean> {
  if (!isFirstPaidOrder || !buyer.referredBy) return false
  const settings = await db.getSettings()
  const reward = Math.max(0, Number(settings.referralReward) || 0)
  if (reward <= 0) return false

  const referrer = await db.getUserByReferralCode(buyer.referredBy)
  if (!referrer || referrer.id === buyer.id) return false

  const records = await db.listReferrals()
  let record: Referral | undefined = records.find(r => r.referredUserId === buyer.id && r.referrerId === referrer.id)
  if (record?.rewarded) return false
  record ??= { id: newId('ref'), referrerId: referrer.id, referredUserId: buyer.id, rewarded: false, rewardAmount: 0, createdAt: nowIso() }

  buyer.rewardCredit = (buyer.rewardCredit ?? 0) + reward
  await db.saveUser({ ...clone(referrer), rewardCredit: (referrer.rewardCredit ?? 0) + reward })
  await db.saveReferral({ ...record, rewarded: true, rewardAmount: reward, orderId: order.id })
  return true
}
