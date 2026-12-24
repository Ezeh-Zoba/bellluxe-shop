// GET /account/session: tiny "who am I?" answer for the (static) storefront header and the newsletter popup.
// Reads the session through the Auth service, so it works the same for mock and Firebase.
// Returns only display basics, never tokens, and is never cached.
import { NextResponse } from 'next/server'
import { marketForCountry } from '@/lib/pricing/markets'
import { getAuth, getDb } from '@/lib/services'

export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'no-store, private' }

export async function GET() {
  try {
    const session = await (await getAuth()).getSession()
    if (!session) return NextResponse.json({ signedIn: false }, { headers })
    const user = await (await getDb()).getUser(session.userId)
    return NextResponse.json({
      signedIn: true,
      name: user?.name ?? session.name,
      email: user?.email ?? session.email,
      picture: user?.photoUrl,
      role: session.role,
      firstOrderDiscountAvailable: Boolean(user?.firstOrderDiscountAvailable),
      // The market this customer saved, else the one their first saved address is in. Only a suggestion for the
      // storefront: it applies when the browser has no market of its own, and only if that market is enabled.
      market: user?.market ?? marketForCountry(user?.addresses?.[0]?.country) ?? undefined,
    }, { headers })
  } catch (err) {
    console.error('[account/session]', err)
    return NextResponse.json({ signedIn: false }, { headers })
  }
}
