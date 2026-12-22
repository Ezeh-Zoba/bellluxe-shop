import type { Metadata } from 'next'
import { getDb } from '@/lib/services'
import { getStorefrontData, noIndex } from '../_lib/data'
import { usableCodesFor, welcomeCode } from '../_lib/rewards'
import { currentSession } from '../_lib/session'
import CheckoutFlow from '../checkout-flow'
import Storefront from '../storefront'

export const metadata: Metadata = {
  title: 'Checkout | Belluxe Studios',
  description: 'Complete your Belluxe Studios order.',
  robots: noIndex,
}

export default async function CheckoutPage() {
  const [data, session] = await Promise.all([getStorefrontData(), currentSession()])
  const db = await getDb()
  const user = session ? await db.getUser(session.userId) : null
  const welcome = user ? welcomeCode(await usableCodesFor(db, user)) : null
  return <Storefront {...data} route="checkout">
    <CheckoutFlow
      settings={data.settings}
      signedIn={Boolean(user)}
      prefill={{ email: user?.email, name: user?.name, address: user?.addresses[0] }}
      saved={user?.addresses ?? []}
      suggestedCode={welcome?.code}
      credit={user?.rewardCredit ?? 0}
    />
  </Storefront>
}
