// Rewards: first-order 5% banner (with the single-use code), reward credit, and the referral link with counts.
import Link from 'next/link'
import CopyButton from '@/components/copy-button'
import { money } from '@/components/money'
import { button, plain } from '@/components/ui'
import type { Discount, StoreSettings, User } from '@/lib/types'
import { formatDay } from './_lib/format'
import { Card } from './account-shell'
import { EmailMyCode, ReferralLink } from './rewards-client'

export type ReferralSummary = { code: string; link: string; referred: number; rewarded: number; credit: number }

const describe = (d: Discount) => (d.type === 'percent' ? `${d.value}% off` : `${money(d.value)} off`)

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="rounded-2xl bg-panel p-4">
    <p className="text-xs text-muted" style={plain}>{label}</p>
    <p className="mt-1 font-editorial text-3xl leading-none">{value}</p>
    {note && <p className="mt-2 text-xs text-muted" style={plain}>{note}</p>}
  </div>
}

export default function RewardsPanel({ user, settings, welcome, extra, summary }: { user: User; settings: StoreSettings; welcome: Discount | null; extra: Discount[]; summary: ReferralSummary | null }) {
  const percent = settings.newsletterDiscountPercent
  const showBanner = user.firstOrderDiscountAvailable || Boolean(welcome)
  const credit = summary?.credit ?? user.rewardCredit
  const shareMessage = 'Shop Belluxe Studios with my link and we both earn a reward.'
  return <Card id="rewards" title="Rewards" icon="rewards">
    <div className="grid gap-5">
      {showBanner && <div className="rounded-2xl bg-ink p-5 text-paper sm:p-6">
        <p className="font-display text-xs uppercase tracking-[.18em] opacity-70">Welcome offer</p>
        <p className="mt-2 font-editorial text-3xl leading-tight">{percent}% off your first order</p>
        {welcome ? <>
          <p className="mt-2 text-sm opacity-80" style={plain}>Single-use code, tied to {user.email}.{welcome.expiresAt ? ` Expires ${formatDay(welcome.expiresAt)}.` : ''} Enter it in the discount field at checkout.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code className="rounded-xl border border-dashed border-paper/50 bg-paper/10 px-4 py-2 text-lg tracking-widest" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700 }}>{welcome.code}</code>
            <CopyButton value={welcome.code} className={`${button} min-h-10 border border-paper/40 px-4 text-paper hover:bg-paper/10`} ariaLabel="Copy discount code" />
            <Link href="/shop" className={`${button} min-h-10 bg-paper px-4 text-ink hover:opacity-85`}>Shop now</Link>
          </div>
        </> : <>
          <p className="mt-2 text-sm opacity-80" style={plain}>You are eligible for {percent}% off your first order. Get your single-use code by email and it will appear here too.</p>
          <EmailMyCode email={user.email} />
        </>}
      </div>}

      {extra.length > 0 && <ul className="grid gap-2" aria-label="Your other discount codes">{extra.map(d => <li key={d.code} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3 pl-4">
        <div className="min-w-0 flex-1" style={plain}><p className="truncate text-base" style={{ fontWeight: 700, letterSpacing: '.08em' }}>{d.code}</p><p className="text-xs text-muted">{describe(d)}{d.expiresAt ? ` · expires ${formatDay(d.expiresAt)}` : ''}</p></div>
        <CopyButton value={d.code} className={`${button} min-h-10 border border-line px-4 hover:bg-panel`} ariaLabel={`Copy code ${d.code}`} />
      </li>)}</ul>}

      <div className="grid gap-3 sm:grid-cols-3">
        <Tile label="Reward credit" value={money(credit)} note={credit > 0 ? 'Spendable at checkout. Tick "Use my credit" before you pay.' : 'Earned from referrals and spendable at checkout.'} />
        <Tile label="Friends joined" value={String(summary?.referred ?? 0)} note="Signed up with your link." />
        <Tile label="Rewards earned" value={String(summary?.rewarded ?? 0)} note="Friends who placed a paid order." />
      </div>

      <div>
        <h3 className="font-editorial text-xl">Refer a friend</h3>
        <p className="mt-1 mb-3 text-sm text-muted" style={plain}>Share your link. When a friend signs up and pays for their first order, you both earn {settings.referralReward > 0 ? `${money(settings.referralReward)} credit` : 'a reward'}.</p>
        {summary ? <ReferralLink link={summary.link} message={shareMessage} /> : <p className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-muted" style={plain}>Your referral link is not available right now. Please try again shortly.</p>}
      </div>
    </div>
  </Card>
}
