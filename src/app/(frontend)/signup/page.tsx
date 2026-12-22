import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getStorefrontData, noIndex } from '../_lib/data'
import { safeNext } from '../_lib/safe-next'
import { currentSession } from '../_lib/session'
import { SignupForm } from '../auth-forms'
import AuthFrame from '../auth-frame'
import Storefront from '../storefront'

export const metadata: Metadata = {
  title: 'Create account | Belluxe Studios',
  description: 'Create a Belluxe Studios account to track orders and earn referral rewards.',
  robots: noIndex,
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string; ref?: string }> }) {
  const sp = await searchParams
  const next = safeNext(sp.next)
  if (await currentSession()) redirect(next)
  const ref = typeof sp.ref === 'string' ? sp.ref.trim().slice(0, 64) : ''
  const data = await getStorefrontData()
  return <Storefront {...data} route="signup">
    <AuthFrame title="Create account" intro="Join Belluxe to track orders, save addresses and earn rewards when friends shop." benefits="list" summary discount={data.settings.newsletterDiscountPercent}>
      <SignupForm next={next} refFromUrl={ref} reward={data.settings.referralReward} />
    </AuthFrame>
  </Storefront>
}
