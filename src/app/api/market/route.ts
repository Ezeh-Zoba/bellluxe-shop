// POST /api/market   Body: { market: 'NG' | 'US' | 'CA' | 'GB' }
// Saves the signed-in customer's chosen market on their account so it follows them to other devices.
// Guests do not need this: their choice lives in the `bl_market` cookie in the browser.
// 200 { ok: true } | 400 unknown or disabled market | 401 not signed in | 403 cross-site | 413 | 500
import type { NextRequest } from 'next/server'
import { isCrossSite, json, readJson } from '@/lib/domain/http'
import { isRecord } from '@/lib/domain/util'
import { normalizeMarkets, resolveMarket } from '@/lib/pricing/markets'
import { getAuth, getDb } from '@/lib/services'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest): Promise<Response> {
  if (isCrossSite(request)) return json({ ok: false, error: 'Cross-site requests are not allowed.' }, 403)

  const body = await readJson(request, 1024)
  if (!body.ok) return json({ ok: false, error: body.error }, body.status)
  const d = body.data
  if (!isRecord(d)) return json({ ok: false, error: 'Choose a market.' }, 400)

  try {
    const session = await (await getAuth()).getSession()
    if (!session) return json({ ok: false, error: 'Sign in to save your market.' }, 401)
    const db = await getDb()
    // Only an enabled market is accepted, and the currency is never taken from the request.
    const market = resolveMarket(normalizeMarkets((await db.getSettings()).markets), d.market)
    if (!market) return json({ ok: false, error: 'That market is not available.' }, 400)
    const user = await db.getUser(session.userId)
    if (!user) return json({ ok: false, error: 'Sign in to save your market.' }, 401)
    if (user.market !== market) await db.saveUser({ ...user, market })
    return json({ ok: true })
  } catch (err) {
    console.error('[api/market]', err)
    return json({ ok: false, error: 'Could not save your market. Please try again.' }, 500)
  }
}
