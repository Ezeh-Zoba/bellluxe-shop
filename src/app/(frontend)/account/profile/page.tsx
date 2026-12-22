import type { Metadata } from 'next'
import { getDb } from '@/lib/services'
import { plain } from '@/components/ui'
import { getStorefrontData, noIndex } from '../../_lib/data'
import { formatDay } from '../../_lib/format'
import { loadAccountOrders } from '../../_lib/orders'
import { requireCustomer } from '../../_lib/session'
import { PasswordReset, ProfileForm } from '../../account-forms'
import AccountShell, { Card } from '../../account-shell'
import Storefront from '../../storefront'

export const metadata: Metadata = {
  title: 'Profile | Belluxe Studios',
  description: 'Your Belluxe Studios profile and sign-in settings.',
  robots: noIndex,
}

export default async function ProfilePage() {
  const { user } = await requireCustomer('/account/profile')
  const db = await getDb()
  const [data, { visible: orders }] = await Promise.all([getStorefrontData(), loadAccountOrders(db, user.id)])

  return <Storefront {...data} route="account">
    <AccountShell user={user} orderCount={orders.length}>
      <div className="grid gap-5">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl">Profile</h1>
          <p className="mt-1 text-sm text-muted" style={plain}>Your name and sign-in settings.</p>
        </div>
        <Card id="profile" title="Your details" icon="profile">
          <ProfileForm name={user.name} email={user.email} provider={user.provider} since={formatDay(user.createdAt)} />
        </Card>
        <Card title="Security" icon="admin">
          <PasswordReset provider={user.provider} email={user.email} />
        </Card>
      </div>
    </AccountShell>
  </Storefront>
}
