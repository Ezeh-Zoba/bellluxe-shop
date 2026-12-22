import type { Metadata } from 'next'
import Link from 'next/link'
import { getReferralSummary } from '@/lib/domain/referrals'
import { getDb } from '@/lib/services'
import { money } from '@/components/money'
import { StatusChip } from '@/components/status-chip'
import { outline, plain, primary } from '@/components/ui'
import { getStorefrontData, noIndex } from '../_lib/data'
import { formatDay } from '../_lib/format'
import { usableCodesFor, welcomeCode } from '../_lib/rewards'
import { loadAccountOrders } from '../_lib/orders'
import { requireCustomer } from '../_lib/session'
import { AddressBook, PasswordReset, ProfileForm } from '../account-forms'
import AccountShell, { Card, EmptyState } from '../account-shell'
import { isActiveStatus, OrderCard, OrderTimeline } from '../order-parts'
import RewardsPanel from '../rewards-panel'
import Storefront from '../storefront'

export const metadata: Metadata = {
  title: 'My account | Belluxe Studios',
  description: 'Your Belluxe Studios orders, rewards, addresses and profile.',
  robots: noIndex,
}

export default async function AccountPage() {
  const { user } = await requireCustomer('/account')
  const db = await getDb()
  const [data, { visible: orders }, usable, summary] = await Promise.all([
    getStorefrontData(),
    loadAccountOrders(db, user.id),
    usableCodesFor(db, user),
    getReferralSummary(user.id).catch((err: unknown) => { console.error('[account] referral summary failed', err); return null }),
  ])
  const welcome = welcomeCode(usable)
  const extra = usable.filter(d => d.code !== welcome?.code)

  const sorted = orders // already newest first, abandoned checkouts removed
  const inFlight = sorted.find(o => isActiveStatus(o.status) && o.status !== 'pending') ?? null
  const first = user.name.split(' ')[0] || user.name
  const credit = summary?.credit ?? user.rewardCredit

  const stat = (label: string, value: string, href: string) => <Link key={label} href={href} className="group min-w-0 rounded-2xl border border-line bg-paper p-3 text-left transition-all hover:border-ink sm:rounded-3xl sm:p-5">
    <p className="font-editorial text-2xl leading-none sm:text-4xl">{value}</p>
    <p className="mt-1 truncate font-display text-[11px] uppercase tracking-wider text-muted sm:text-xs">{label}</p>
  </Link>

  return <Storefront {...data} route="account">
    <AccountShell user={user} active="overview" orderCount={orders.length}>
      <div className="grid gap-5">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl">Hi, {first}</h1>
          <p className="mt-1 text-sm text-muted" style={plain}>Member since {formatDay(user.createdAt)}</p>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {stat('Orders', String(orders.length), '/account/orders')}
          {stat('Reward credit', money(credit), '/account#rewards')}
          {stat('Addresses', String(user.addresses.length), '/account#addresses')}
        </div>

        {inFlight && <Card title="Your latest order" icon="orders" action={<Link href={`/account/orders/${inFlight.id}`} className="shrink-0 text-sm underline underline-offset-4">Details</Link>}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><p className="font-display uppercase">{inFlight.id}</p><StatusChip status={inFlight.status} /></div>
          <div className="rounded-2xl bg-panel p-4"><OrderTimeline order={inFlight} /></div>
        </Card>}

        <RewardsPanel user={user} settings={data.settings} welcome={welcome} extra={extra} summary={summary} />

        <Card title="Recent orders" icon="orders" action={sorted.length > 3 ? <Link href="/account/orders" className="shrink-0 text-sm underline underline-offset-4">All orders</Link> : undefined}>
          {sorted.length === 0
            ? <EmptyState title="No orders yet" body="When you place an order you can track it here, step by step." cta={<Link href="/shop" className={`${primary} mt-2`}>Start shopping</Link>} />
            : <div className="grid gap-4">{sorted.slice(0, 3).map(o => <OrderCard key={o.id} order={o} />)}</div>}
        </Card>

        <Card id="profile" title="Profile" icon="profile">
          <ProfileForm name={user.name} email={user.email} provider={user.provider} since={formatDay(user.createdAt)} />
        </Card>

        <Card id="addresses" title="Addresses" icon="addresses">
          <AddressBook addresses={user.addresses} />
        </Card>

        <Card title="Security" icon="admin">
          <PasswordReset provider={user.provider} email={user.email} />
        </Card>

        <p className="text-sm text-muted" style={plain}>Need a hand? <Link href="/contact" className="underline underline-offset-4">Contact us</Link> or email {data.settings.supportEmail}. <Link href="/shop" className={`${outline} ml-2 min-h-10 px-4`}>Continue shopping</Link></p>
      </div>
    </AccountShell>
  </Storefront>
}
