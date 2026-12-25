// POST /api/stock-alerts
// Body: { email, slug, color?, size?, website? }   (`website` is a honeypot: bots fill it)
// 200 { ok: true }   the shopper is emailed once when the product is back in stock
// 400 { ok: false, error } | 403 cross-site | 413 | 429 | 500
import type { NextRequest } from 'next/server'
import { botBlockedResponse } from '@/lib/domain/bot'
import { isCrossSite, json, readJson, tooManyRequests } from '@/lib/domain/http'
import { clientIp, envLimit, rateLimit } from '@/lib/domain/rate-limit'
import { subscribeStockAlert } from '@/lib/domain/stock-alerts'
import { isRecord } from '@/lib/domain/util'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WINDOW_MS = 10 * 60_000

export async function POST(request: NextRequest): Promise<Response> {
  if (isCrossSite(request)) return json({ ok: false, error: 'Cross-site requests are not allowed.' }, 403)
  const bot = await botBlockedResponse() // Vercel BotID: 403 only when it positively says bot
  if (bot) return bot

  const limit = await rateLimit(`stock-alerts:${clientIp(request.headers)}`, envLimit('STOCK_ALERT_RATE_LIMIT', 10), WINDOW_MS)
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec)

  const body = await readJson(request, 4 * 1024)
  if (!body.ok) return json({ ok: false, error: body.error }, body.status)
  const d = body.data
  if (!isRecord(d) || typeof d.email !== 'string' || typeof d.slug !== 'string') {
    return json({ ok: false, error: 'Enter a valid email address.' }, 400)
  }
  if (typeof d.website === 'string' && d.website.trim() !== '') return json({ ok: true }) // honeypot

  try {
    const result = await subscribeStockAlert({
      email: d.email,
      slug: d.slug,
      color: typeof d.color === 'string' ? d.color : undefined,
      size: typeof d.size === 'string' ? d.size : undefined,
    })
    return json(result, result.ok ? 200 : 400)
  } catch (e) {
    console.error(`[api/stock-alerts] unexpected error: ${e instanceof Error ? e.message : String(e)}`)
    return json({ ok: false, error: 'We could not save your alert right now. Please try again.' }, 500)
  }
}
