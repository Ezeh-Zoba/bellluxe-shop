// POST /api/contact
// Body: { name, email, subject?, message (10-2000 chars), website? }   (`website` is a honeypot: bots fill it)
// 200 { ok: true }
// 422 { ok: false, error, fieldErrors }  keys: name, email, subject, message
// 400 | 403 cross-site | 413 | 429 | 500 { ok: false, error }
import type { NextRequest } from 'next/server'
import { submitContact } from '@/lib/domain/contact'
import { botBlockedResponse } from '@/lib/domain/bot'
import { isCrossSite, json, readJson, tooManyRequests } from '@/lib/domain/http'
import { clientIp, envLimit, rateLimit } from '@/lib/domain/rate-limit'
import { isRecord } from '@/lib/domain/util'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WINDOW_MS = 10 * 60_000

export async function POST(request: NextRequest): Promise<Response> {
  if (isCrossSite(request)) return json({ ok: false, error: 'Cross-site requests are not allowed.' }, 403)
  const bot = await botBlockedResponse() // Vercel BotID: 403 only when it positively says bot
  if (bot) return bot

  const limit = await rateLimit(`contact:${clientIp(request.headers)}`, envLimit('CONTACT_RATE_LIMIT', 5), WINDOW_MS)
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec)

  const body = await readJson(request, 16 * 1024)
  if (!body.ok) return json({ ok: false, error: body.error }, body.status)
  const d = body.data
  if (!isRecord(d)) return json({ ok: false, error: 'Request body must be a JSON object.' }, 400)

  try {
    // Only known fields are forwarded; submitContact re-validates every one of them.
    const result = await submitContact({
      name: d.name as string,
      email: d.email as string,
      subject: d.subject as string | undefined,
      message: d.message as string,
      website: d.website as string | undefined,
    })
    if (result.ok) return json({ ok: true })
    return json(result, result.fieldErrors ? 422 : 500)
  } catch (e) {
    console.error(`[api/contact] unexpected error: ${e instanceof Error ? e.message : String(e)}`)
    return json({ ok: false, error: 'We could not send your message right now. Please try again in a moment.' }, 500)
  }
}
