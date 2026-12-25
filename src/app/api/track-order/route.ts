// POST /api/track-order
// Body: { orderId, email }
// 200 { ok: true, order }   order is a PublicOrder (no userId, paymentReference, stockDeducted, creditSettled, staff notes)
// 404 { ok: false, error: 'We could not find an order matching those details' }   SAME answer for every mismatch
// 400 (body not usable) | 403 cross-site | 413 | 429 (10 tries / 10 min / IP: stops order-number enumeration)
import type { NextRequest } from 'next/server'
import { botBlockedResponse } from '@/lib/domain/bot'
import { isCrossSite, json, readJson, tooManyRequests } from '@/lib/domain/http'
import { clientIp, envLimit, rateLimit } from '@/lib/domain/rate-limit'
import { TRACK_NOT_FOUND, trackOrder } from '@/lib/domain/tracking'
import { isRecord } from '@/lib/domain/util'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WINDOW_MS = 10 * 60_000

export async function POST(request: NextRequest): Promise<Response> {
  if (isCrossSite(request)) return json({ ok: false, error: 'Cross-site requests are not allowed.' }, 403)
  const bot = await botBlockedResponse() // Vercel BotID: 403 only when it positively says bot
  if (bot) return bot

  // Counted BEFORE the lookup and for every attempt, hit or miss.
  const limit = await rateLimit(`track-order:${clientIp(request.headers)}`, envLimit('TRACK_ORDER_RATE_LIMIT', 10), WINDOW_MS)
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec)

  const body = await readJson(request, 2 * 1024)
  if (!body.ok) return json({ ok: false, error: body.error }, body.status)
  const d = body.data
  if (!isRecord(d) || typeof d.orderId !== 'string' || typeof d.email !== 'string') {
    return json({ ok: false, error: 'Enter your order number and the email you ordered with.' }, 400)
  }

  const result = await trackOrder({ orderId: d.orderId, email: d.email })
  if (result.ok) return json(result, 200)
  return json({ ok: false, error: TRACK_NOT_FOUND }, 404)
}
