// Server-side session helpers for storefront pages.
import { redirect } from 'next/navigation'
import { withoutMfa } from '@/lib/domain/mfa'
import { getAuth, getDb } from '@/lib/services'
import type { Session, User } from '@/lib/types'

export async function currentSession(): Promise<Session | null> {
  return (await getAuth()).getSession()
}

/**
 * Signed-in customer, or redirect to /login?next=<path>.
 * Behaves like Auth.requireUser() but keeps the page the customer was heading to.
 */
export async function requireCustomer(next: string): Promise<{ session: Session; user: User }> {
  const session = await currentSession()
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`)
  const user = await (await getDb()).getUser(session.userId)
  // Cookie still valid but the account is gone (e.g. the mock store was reset): ask for a fresh sign-in.
  // `stale=1` stops /login from bouncing straight back here.
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}&stale=1`)
  // These pages pass `user` to Client Components, so the admin two-factor fields (an admin can open /account too) never leave the server.
  return { session, user: withoutMfa(user) }
}
