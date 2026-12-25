// Mock only: clears the two-step sign-in enrolment of the MOCK admin (admin@belluxe.test), so the e2e helper can enrol
// again when it no longer knows the authenticator secret. Refused unless BOTH the database and sign-in are mocked, so it can
// never touch a real account; the live equivalent is scripts/reset-admin-2fa.mjs, run by the owner.
import { NextResponse } from 'next/server'
import { withoutMfa } from '@/lib/domain/mfa'
import { getDb, modes } from '@/lib/services'
import { MOCK_ACCOUNTS } from '@/lib/services/db/seed'
import { devToolsAllowed } from '../guard'

export const dynamic = 'force-dynamic'

export async function POST() {
  if (modes.auth !== 'mock' || modes.data !== 'mock' || !devToolsAllowed()) return new NextResponse(null, { status: 404 })
  const db = await getDb()
  const user = await db.getUser(MOCK_ACCOUNTS[0].id) // u_admin, admin@belluxe.test
  if (user?.role === 'admin') await db.saveUser(withoutMfa(user))
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
