import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { modes } from '@/lib/services'
import { getStorefrontData, noIndex } from '../_lib/data'
import { safeNext } from '../_lib/safe-next'
import { currentSession } from '../_lib/session'
import { LoginForm } from '../auth-forms'
import { devToolsAllowed } from '../dev/guard'
import AuthFrame from '../auth-frame'
import Storefront from '../storefront'

export const metadata: Metadata = {
  title: 'Sign in | Belluxe Studios',
  description: 'Sign in to your Belluxe Studios account to track orders and manage your rewards.',
  robots: noIndex,
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; stale?: string }> }) {
  const sp = await searchParams
  const next = safeNext(sp.next)
  const stale = sp.stale === '1'
  // Already signed in: go where they were heading. (`stale` means the cookie points at a missing account.)
  if (!stale && (await currentSession())) redirect(next)
  const data = await getStorefrontData()
  return <Storefront {...data} route="login">
    <AuthFrame title="Sign in" intro="Track orders, save your addresses and collect rewards." benefits="list" discount={data.settings.newsletterDiscountPercent}>
      <LoginForm next={next} stale={stale} demo={modes.auth === 'mock' && devToolsAllowed()} />
    </AuthFrame>
  </Storefront>
}
