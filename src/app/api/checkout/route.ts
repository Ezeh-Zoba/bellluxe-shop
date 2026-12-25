// POST /api/checkout
// Body: { lines: [{ slug, color?, size?, qty }], email, name, fulfilment?: 'delivery' | 'pickup', address: { line1, line2?, city, state, country, phone? } (pickup: only phone, optional), discountCode?, useCredit?, gift?, note? }
// 200 { ok: true, orderId, checkoutUrl, creditUsed, total }  -> send the browser to checkoutUrl to pay
//     creditUsed = referral credit (NGN) applied to this order (0 for guests / when not requested); total = amount to pay
// 422 { ok: false, error, fieldErrors }   -> keys: email, name, address.<field>, lines, lines.<i>.<field>, discountCode, note
// 400 / 413 / 429 / 500 { ok: false, error }
// Prices, userId and origin are NEVER read from the body: prices come from the Db, userId from the session.
import type { NextRequest } from 'next/server'
import { placeOrder, type PlaceOrderInput } from '@/lib/domain/checkout'
import { botBlockedResponse } from '@/lib/domain/bot'
import { isCrossSite, json, readJson, requestOrigin, tooManyRequests } from '@/lib/domain/http'
import { clientIp, envLimit, rateLimit } from '@/lib/domain/rate-limit'
import { isRecord } from '@/lib/domain/util'
import { getAuth } from '@/lib/services'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WINDOW_MS = 10 * 60_000

export async function POST(request: NextRequest): Promise<Response> {
  if (isCrossSite(request)) return json({ ok: false, error: 'Cross-site requests are not allowed.' }, 403)
  const bot = await botBlockedResponse() // Vercel BotID: 403 only when it positively says bot
  if (bot) return bot

  const limit = await rateLimit(`checkout:${clientIp(request.headers)}`, envLimit('CHECKOUT_RATE_LIMIT', 30), WINDOW_MS)
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec)

  const body = await readJson(request)
  if (!body.ok) return json({ ok: false, error: body.error }, body.status)
  if (!isRecord(body.data)) return json({ ok: false, error: 'Request body must be a JSON object.' }, 400)
  const d = body.data

  let userId: string | null = null
  try {
    userId = (await (await getAuth()).getSession())?.userId ?? null
  } catch {
    userId = null // a broken session must not block guest checkout
  }

  try {
    // Only known fields are forwarded; placeOrder re-validates every one of them.
    const result = await placeOrder({
      lines: d.lines as PlaceOrderInput['lines'],
      email: d.email as string,
      name: d.name as string,
      address: d.address as PlaceOrderInput['address'],
      fulfilment: d.fulfilment === 'pickup' ? 'pickup' : 'delivery',
      discountCode: d.discountCode as string | undefined,
      gift: d.gift === true,
      note: d.note as string | undefined, // plain text, validated and length-limited by placeOrder
      useCredit: d.useCredit === true, // honoured only for a signed-in user; the amount is computed server-side
      userId,
      origin: requestOrigin(request),
    })
    if (result.ok) return json(result, 200)
    return json(result, result.fieldErrors ? 422 : 400)
  } catch (e) {
    console.error(`[api/checkout] unexpected error: ${e instanceof Error ? e.message : String(e)}`)
    return json({ ok: false, error: 'Something went wrong while placing your order. Please try again.' }, 500)
  }
}
