// Server-only admin access check, used by the admin layout, the admin page and every server action.
// Layouts do not re-render on client navigation and server actions are public POST endpoints, so the page
// and each action must check again; this one function is the single source of truth.
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { getAuth } from '@/lib/services'
import type { Session } from '@/lib/types'

export type AdminAccess = { kind: 'ok'; session: Session } | { kind: 'forbidden'; session: Session }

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
  return { kind: 'ok', session: await auth.requireAdmin() }
})

/** First line of every server action. Redirects anonymous callers; throws for signed-in non-admins. */
export async function requireAdminSession(): Promise<Session> {
  const access = await getAdminAccess()
  if (access.kind !== 'ok') throw new Error('Forbidden')
  return access.session
}
