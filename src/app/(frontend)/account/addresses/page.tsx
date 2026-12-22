import type { Metadata } from 'next'
import { getDb } from '@/lib/services'
import { plain } from '@/components/ui'
import { getStorefrontData, noIndex } from '../../_lib/data'
import { loadAccountOrders } from '../../_lib/orders'
import { requireCustomer } from '../../_lib/session'
import { AddressBook } from '../../account-forms'
import AccountShell, { Card } from '../../account-shell'
import Storefront from '../../storefront'

export const metadata: Metadata = {
  title: 'Addresses | Belluxe Studios',
  description: 'Your saved Belluxe Studios delivery addresses.',
  robots: noIndex,
}

export default async function AddressesPage() {
  const { user } = await requireCustomer('/account/addresses')
  const db = await getDb()
  const [data, { visible: orders }] = await Promise.all([getStorefrontData(), loadAccountOrders(db, user.id)])

  return <Storefront {...data} route="account">
    <AccountShell user={user} orderCount={orders.length}>
      <div className="grid gap-5">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl">Addresses</h1>
          <p className="mt-1 text-sm text-muted" style={plain}>The first address is your default and fills in at checkout. Save up to 5.</p>
        </div>
        <Card id="addresses"><AddressBook addresses={user.addresses} /></Card>
      </div>
    </AccountShell>
  </Storefront>
}
