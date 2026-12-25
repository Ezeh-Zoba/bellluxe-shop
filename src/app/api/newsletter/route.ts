// POST /api/newsletter
// Body: { email, source?: 'popup' | 'footer' | 'checkout', website?: '' }   (`website` is a honeypot: bots fill it)
// 200 { ok: true }            the same for a new and an already-subscribed address; the 5% first-order code is NEVER in the response: it is emailed to the address
// 400 { ok: false, error } | 429 | 500
import type { NextRequest } from 'next/server'
import { botBlockedResponse } from '@/lib/domain/bot'
import { isCrossSite, json, readJson, tooManyRequests } from '@/lib/domain/http'
import { subscribe } from '@/lib/domain/newsletter'
import { clientIp, envLimit, rateLimit } from '@/lib/domain/rate-limit'
import { isRecord } from '@/lib/domain/util'
import type { Subscriber } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WINDOW_MS = 10 * 60_000
// 'admin' is deliberately not accepted from the public endpoint.
const PUBLIC_SOURCES: Subscriber['source'][] = ['popup', 'footer', 'checkout']

export async function POST(request: NextRequest): Promise<Response> {
  if (isCrossSite(request)) return json({ ok: false, error: 'Cross-site requests are not allowed.' }, 403)
  const bot = await botBlockedResponse() // Vercel BotID: 403 only when it positively says bot
  if (bot) return bot

  const limit = await rateLimit(`newsletter:${clientIp(request.headers)}`, envLimit('NEWSLETTER_RATE_LIMIT', 10), WINDOW_MS)
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec)

  const body = await readJson(request, 4 * 1024)
  if (!body.ok) return json({ ok: false, error: body.error }, body.status)
  const d = body.data
  if (!isRecord(d) || typeof d.email !== 'string') {
    return json({ ok: false, error: 'Enter a valid email address.' }, 400)
  }

  // Honeypot: a hidden field real visitors never fill. Pretend it worked so bots learn nothing.
  if (typeof d.website === 'string' && d.website.trim() !== '') return json({ ok: true })

  const source = PUBLIC_SOURCES.find(s => s === d.source) ?? 'footer'
  try {
    const result = await subscribe({ email: d.email, source })
    if (!result.ok) return json({ ok: false, error: result.error }, 400)
    return json({ ok: true }, 200) // the same answer for a new and an existing address; never include the code
  } catch (e) {
    console.error(`[api/newsletter] unexpected error: ${e instanceof Error ? e.message : String(e)}`)
    return json({ ok: false, error: 'We could not subscribe you right now. Please try again.' }, 500)
  }
}
