// Server-only admin access check, used by the admin layout, the admin page and every server action.
// Layouts do not re-render on client navigation and server actions are public POST endpoints, so the page
// and each action must check again; this one function is the single source of truth.
//
// Admins need two things: a signed-in admin session AND the `bl_mfa` cookie that proves they entered a code from their
// authenticator app in the last 12 hours (src/lib/domain/mfa.ts). Without the second, access is `mfa`, never `ok`.
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { MFA_COOKIE, isEnrolled } from '@/lib/domain/mfa'
import { proofCookieValid } from '@/lib/domain/mfa-crypto'
import { getAuth, getDb } from '@/lib/services'
import type { Session } from '@/lib/types'

export type AdminAccess =
  | { kind: 'ok'; session: Session }
  | { kind: 'forbidden'; session: Session }
  /** Signed in as an admin but no valid two-step proof yet: show the code screen (enrolled) or the set-up screen (not). */
  | { kind: 'mfa'; session: Session; enrolled: boolean }

/**
 * Anonymous visitors are redirected to the login page (and come back to the admin afterwards).
 * Signed-in customers get `forbidden` so the layout can explain it, instead of bouncing them through
 * /login (which would send an already signed-in user straight back here, in a loop).
 */
export const getAdminAccess = cache(async (): Promise<AdminAccess> => {
  const auth = await getAuth()
  const session = await auth.getSession()
  if (!session) redirect('/login?next=%2Fadmin')
  if (session.role !== 'admin') return { kind: 'forbidden', session }
  // The adapter's own check is the canonical one (live mode may re-verify the token and its claims).
  const admin = await auth.requireAdmin()
  const user = await (await getDb()).getUser(admin.userId)
  // The user document is the source of truth for enrolment; a missing document gets the same set-up screen (no proof can exist).
  const proof = (await cookies()).get(MFA_COOKIE)?.value
  if (!isEnrolled(user) || !proofCookieValid(proof, admin.userId, user?.totpEnabledAt)) return { kind: 'mfa', session: admin, enrolled: isEnrolled(user) }
  return { kind: 'ok', session: admin }
})

/** First line of every server action. Redirects anonymous callers; throws for signed-in non-admins and for admins who have not passed the two-step check. */
export async function requireAdminSession(): Promise<Session> {
  const access = await getAdminAccess()
  if (access.kind !== 'ok') throw new Error('Forbidden')
  return access.session
}

/** For the two-step screens only: an admin who is signed in but has not entered a code yet. Anyone else gets Forbidden. */
export async function requireAdminForMfa(): Promise<{ session: Session; enrolled: boolean }> {
  const access = await getAdminAccess()
  if (access.kind !== 'mfa') throw new Error('Forbidden')
  return { session: access.session, enrolled: access.enrolled }
}
