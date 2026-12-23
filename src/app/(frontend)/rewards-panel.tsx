// Rewards: first-order 5% banner (with the single-use code), reward credit, and the referral code and link with counts.
// `compact` is the short version for the account overview (welcome code + referral code); the full panel lives at /account/rewards.
import Link from 'next/link'
import CopyButton from '@/components/copy-button'
import { money } from '@/components/money'
import { button, outline, plain } from '@/components/ui'
import type { Discount, StoreSettings, User } from '@/lib/types'
import { formatDay } from './_lib/format'
import { Card, cardAction } from './account-shell'
import { EmailMyCode, ReferralLink } from './rewards-client'

export type ReferralSummary = { code: string; link: string; referred: number; rewarded: number; credit: number }

const describe = (d: Discount) => (d.type === 'percent' ? `${d.value}% off` : `${money(d.value)} off`)

function Tile({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-2xl bg-panel p-3 sm:p-4">
    <p className="text-xs text-muted" style={plain}>{label}</p>
    <p className="mt-1 font-editorial text-xl leading-none whitespace-nowrap min-[400px]:text-2xl sm:text-3xl">{value}</p>
  </div>
}

/** Friends joined vs friends who paid: only counts we already have, no invented tiers. */
function ReferralProgress({ referred, rewarded }: { referred: number; rewarded: number }) {
  const pct = referred > 0 ? Math.round((Math.min(rewarded, referred) / referred) * 100) : 0
  return <div className="mb-3 rounded-2xl border border-line p-3">
    <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-ok" style={{ width: `${pct}%` }} /></div>
    <p className="mt-2 text-xs text-muted" style={plain}>{referred === 0 ? 'No friends yet. Share your code to get started.' : `${rewarded} of ${referred} friend${referred === 1 ? '' : 's'} who joined ${rewarded === 1 ? 'has' : 'have'} placed a first order.`}</p>
  </div>
}

export default function RewardsPanel({ user, settings, welcome, extra, summary, compact = false }: { user: User; settings: StoreSettings; welcome: Discount | null; extra: Discount[]; summary: ReferralSummary | null; compact?: boolean }) {
  const percent = settings.newsletterDiscountPercent
  const showBanner = user.firstOrderDiscountAvailable || Boolean(welcome)
  const credit = summary?.credit ?? user.rewardCredit
  const shareMessage = 'Shop Belluxe Studios with my link and we both earn a reward.'
  const reward = settings.referralReward > 0 ? `${money(settings.referralReward)} credit` : 'a reward'
  const banner = showBanner && <div className="rounded-2xl bg-brand p-5 text-on-brand sm:p-6">
    <p className="font-display text-xs uppercase tracking-[.18em] opacity-70">Welcome offer</p>
    <p className="mt-2 font-editorial text-3xl leading-tight">{percent}% off your first order</p>
    {welcome ? <>
      <p className="mt-2 text-sm opacity-80" style={plain}>Single-use code, tied to <span className="break-all">{user.email}</span>.{welcome.expiresAt ? ` Expires ${formatDay(welcome.expiresAt)}.` : ''} Enter it in the discount field at checkout.</p>
      <div className="mt-4 grid gap-3">
        <code className="block rounded-xl border border-dashed border-paper/50 bg-paper/10 px-4 py-3 text-center text-lg tracking-wider break-all sm:text-xl sm:tracking-widest" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700 }}>{welcome.code}</code>
        <div className="grid grid-cols-2 gap-2">
          <CopyButton value={welcome.code} className={`${button} min-h-11 border border-paper/40 px-3 whitespace-nowrap text-paper hover:bg-paper/10`} ariaLabel="Copy discount code" />
          <Link href="/shop" className={`${button} min-h-11 bg-paper px-3 whitespace-nowrap text-ink hover:opacity-85`}>Shop now</Link>
        </div>
      </div>
    </> : <>
      <p className="mt-2 text-sm opacity-80" style={plain}>You are eligible for {percent}% off your first order. Get your single-use code by email and it will appear here too.</p>
      <EmailMyCode email={user.email} />
    </>}
  </div>

  if (compact) {
    return <Card id="rewards" title="Rewards" icon="rewards" action={<Link href="/account/rewards" className={cardAction}>View all</Link>}>
      <div className="grid gap-4">
        {banner}
        {summary
          ? <div className="rounded-2xl bg-panel p-4">
            <p className="text-xs text-muted" style={plain}>Refer a friend. You both earn {reward}.</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <code className="min-w-0 break-all font-editorial text-2xl leading-none tracking-wide">{summary.code}</code>
              <CopyButton value={summary.code} label="Copy code" className={`${outline} min-h-11 px-5`} ariaLabel="Copy referral code" />
            </div>
          </div>
          : <p className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-muted" style={plain}>Your referral link is not available right now. Please try again shortly.</p>}
      </div>
    </Card>
  }

  // The page heading already says "Rewards", so the full card has no title of its own.
  return <Card id="rewards">
    <div className="grid gap-5">
      {banner}

      {extra.length > 0 && <ul className="grid gap-2" aria-label="Your other discount codes">{extra.map(d => <li key={d.code} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3 pl-4">
        <div className="min-w-0 flex-1" style={plain}><p className="break-all text-base" style={{ fontWeight: 700, letterSpacing: '.08em' }}>{d.code}</p><p className="text-xs text-muted">{describe(d)}{d.expiresAt ? ` · expires ${formatDay(d.expiresAt)}` : ''}</p></div>
        <CopyButton value={d.code} className={`${button} min-h-11 border border-line px-4 hover:bg-panel`} ariaLabel={`Copy code ${d.code}`} />
      </li>)}</ul>}

      <div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Tile label="Credit" value={money(credit)} />
          <Tile label="Joined" value={String(summary?.referred ?? 0)} />
          <Tile label="Rewarded" value={String(summary?.rewarded ?? 0)} />
        </div>
        <p className="mt-2 text-xs text-muted" style={plain}>{credit > 0 ? 'Credit is spendable at checkout: tick "Use my credit" before you pay.' : 'Credit is earned from referrals and spendable at checkout.'} Rewarded means a friend placed a paid first order.</p>
      </div>

      <div>
        <h3 className="font-editorial text-xl">Refer a friend</h3>
        <p className="mt-1 mb-3 text-sm text-muted" style={plain}>Share your link. When a friend signs up and pays for their first order, you both earn {reward}.</p>
        {summary ? <>
          <ReferralProgress referred={summary.referred} rewarded={summary.rewarded} />
          <ReferralLink code={summary.code} link={summary.link} message={shareMessage} />
        </> : <p className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-muted" style={plain}>Your referral link is not available right now. Please try again shortly.</p>}
      </div>
    </div>
  </Card>
}
