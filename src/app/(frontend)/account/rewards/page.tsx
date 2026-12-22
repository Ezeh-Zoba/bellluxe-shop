import type { Metadata } from 'next'
import { getReferralSummary } from '@/lib/domain/referrals'
import { getDb } from '@/lib/services'
import { plain } from '@/components/ui'
import { getStorefrontData, noIndex } from '../../_lib/data'
import { loadAccountOrders } from '../../_lib/orders'
import { usableCodesFor, welcomeCode } from '../../_lib/rewards'
import { requireCustomer } from '../../_lib/session'
import AccountShell from '../../account-shell'
import RewardsPanel from '../../rewards-panel'
import Storefront from '../../storefront'

export const metadata: Metadata = {
  title: 'Rewards | Belluxe Studios',
  description: 'Your Belluxe Studios welcome offer, reward credit and referral link.',
  robots: noIndex,
}

export default async function RewardsPage() {
  const { user } = await requireCustomer('/account/rewards')
  const db = await getDb()
  const [data, { visible: orders }, usable, summary] = await Promise.all([
    getStorefrontData(),
    loadAccountOrders(db, user.id),
    usableCodesFor(db, user),
    getReferralSummary(user.id).catch((err: unknown) => { console.error('[account] referral summary failed', err); return null }),
  ])
  const welcome = welcomeCode(usable)
  const extra = usable.filter(d => d.code !== welcome?.code)

  return <Storefront {...data} route="account">
    <AccountShell user={user} orderCount={orders.length}>
      <div className="grid gap-5">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl">Rewards</h1>
          <p className="mt-1 text-sm text-muted" style={plain}>Your welcome offer, credit and referrals.</p>
        </div>
        <RewardsPanel user={user} settings={data.settings} welcome={welcome} extra={extra} summary={summary} />
      </div>
    </AccountShell>
  </Storefront>
}
