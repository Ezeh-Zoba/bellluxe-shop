// Vercel BotID verdicts for the abuse-prone entry points (sign-up, login, checkout, forms). Server-only.
//
// Fails OPEN: BotID only blocks when it positively says "bot" (and it is not a verified good bot). Any error
// (running outside Vercel, no OIDC token, BotID unreachable) logs a warning and lets the request through, so
// local development, the mock server and `next start` keep working with no Vercel setup. In `next dev`
// checkBotId() itself returns "human" without calling Vercel.
import { checkBotId } from 'botid/server'

export const BOT_BLOCKED_MESSAGE = "We couldn't verify this request. Please refresh the page and try again."

/** True only when BotID positively classifies the current request as a bot (verified good bots are let through). */
export async function isBlockedBot(): Promise<boolean> {
  try {
    const verdict = await checkBotId()
    return verdict.isBot && !verdict.isVerifiedBot
  } catch (err) {
    console.warn(`[botid] check failed, allowing the request: ${err instanceof Error ? err.message : String(err)}`)
    return false
  }
}

/** Route-handler helper: a 403 Response when the request is a bot, otherwise null. Same { ok, error } shape as the routes. */
export async function botBlockedResponse(): Promise<Response | null> {
  if (!(await isBlockedBot())) return null
  return Response.json({ ok: false, error: BOT_BLOCKED_MESSAGE }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
}
