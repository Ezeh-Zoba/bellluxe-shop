import type { Metadata } from 'next'
import Link from 'next/link'
import { getReferralSummary } from '@/lib/domain/referrals'
import { getDb } from '@/lib/services'
import { money } from '@/components/money'
import { StatusChip } from '@/components/status-chip'
import { outline, plain, primary } from '@/components/ui'
import { getStorefrontData, noIndex } from '../_lib/data'
import { formatDay } from '../_lib/format'
import { planReorder } from '../_lib/order-helpers'
import { loadAccountOrders } from '../_lib/orders'
import { usableCodesFor, welcomeCode } from '../_lib/rewards'
import { requireCustomer } from '../_lib/session'
import AccountShell, { Card, cardAction, EmptyState } from '../account-shell'
import { isActiveStatus, OrderCard, OrderProgress, statusSummary, TrackingBlock } from '../order-parts'
import { ReorderButton } from '../reorder-button'
import RewardsPanel from '../rewards-panel'
import Storefront from '../storefront'

export const metadata: Metadata = {
  title: 'My account',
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

  // Newest first, abandoned checkouts already removed. The newest order gets its own card, so the list below skips it.
  const latest = orders[0] ?? null
  const earlier = orders.slice(1, 3)
  const first = user.name.split(' ')[0] || user.name
  const credit = summary?.credit ?? user.rewardCredit
  const latestPlan = latest?.status === 'delivered' ? planReorder(latest.lines, data.products) : null

  const stat = (label: string, value: string, href: string) => <Link key={label} href={href} className="group flex min-h-20 min-w-0 flex-col justify-center rounded-2xl border border-line bg-paper p-3 text-left transition-all hover:border-ink sm:rounded-3xl sm:p-5">
    <p className="font-editorial text-lg leading-none whitespace-nowrap min-[360px]:text-xl min-[400px]:text-2xl sm:text-4xl">{value}</p>
    <p className="mt-1.5 font-display text-[10px] uppercase tracking-wide whitespace-nowrap text-muted min-[400px]:text-[11px] min-[400px]:tracking-wider sm:text-xs">{label}</p>
  </Link>

  return <Storefront {...data} route="account">
    <AccountShell user={user} orderCount={orders.length}>
      <div className="grid gap-4 sm:gap-5">
        <div>
          <h1 className="font-editorial text-2xl sm:text-4xl">Hi, {first}</h1>
          <p className="mt-1 text-sm text-muted" style={plain}>Member since {formatDay(user.createdAt)}</p>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {stat('Orders', String(orders.length), '/account/orders')}
          {stat('Credit', money(credit), '/account/rewards')}
          {stat('Addresses', String(user.addresses.length), '/account/addresses')}
        </div>

        {latest
          ? <Card title="Latest order" icon="orders" action={<Link href={`/account/orders/${latest.id}`} className={cardAction}>Details</Link>}>
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-display uppercase">{latest.id}</p><StatusChip status={latest.status} /></div>
              <p className="text-sm" style={plain}>{statusSummary(latest)}</p>
              <div className="rounded-2xl bg-panel p-4"><OrderProgress order={latest} /></div>
              <TrackingBlock order={latest} />
              <div className="flex flex-wrap items-start gap-2">
                <Link href={`/account/orders/${latest.id}`} className={`${isActiveStatus(latest.status) ? primary : outline} flex-1 px-5 sm:flex-none`}>{isActiveStatus(latest.status) ? 'Track order' : 'View order'}</Link>
                {latestPlan && <ReorderButton plan={latestPlan} />}
              </div>
            </div>
          </Card>
          : <Card title="Orders" icon="orders"><EmptyState title="No orders yet" body="When you place an order you can track it here, step by step." cta={<Link href="/shop" className={`${primary} mt-2`}>Start shopping</Link>} /></Card>}

        <RewardsPanel compact user={user} settings={data.settings} welcome={welcome} extra={extra} summary={summary} />

        {earlier.length > 0 && <Card title="Earlier orders" icon="orders" action={orders.length > 3 ? <Link href="/account/orders" className={cardAction}>All orders</Link> : undefined}>
          <div className="grid gap-4">{earlier.map(o => <OrderCard key={o.id} order={o} products={data.products} />)}</div>
        </Card>}

        <p className="text-sm text-muted" style={plain}>Need a hand? <Link href="/contact" className="underline underline-offset-4">Contact us</Link> or email {data.settings.supportEmail}.</p>
        <div><Link href="/shop" className={`${outline} w-full sm:w-auto`}>Continue shopping</Link></div>
      </div>
    </AccountShell>
  </Storefront>
}
