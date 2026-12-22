// LIVE Mail adapter: Mailtrap, over plain fetch (no SDK needed).
//   https://api-docs.mailtrap.io/docs/mailtrap-api-docs/67f1d70aeb62c-send-email-including-templates
//
// Env (server-only):
//   MAILTRAP_API_TOKEN   API token. Use an "Email Sending" token for real delivery, or a
//                        Testing token when MAILTRAP_INBOX_ID is set.
//   MAIL_FROM            Sender, either `hello@yourdomain.com` or `Belluxe Studios <hello@yourdomain.com>`.
//                        The domain must be verified in Mailtrap (SPF, DKIM, DMARC) for real sending.
//   MAILTRAP_INBOX_ID    Optional. When set, mail goes to that Mailtrap TESTING inbox (sandbox)
//                        instead of real recipients. Remove it to go live.
//
// send() throws when Mailtrap rejects a message. Callers that must not fail because of
// an email (payment webhooks, order status changes) should catch and log.
import type { Mail } from '../contracts'

const SEND_URL = 'https://send.api.mailtrap.io/api/send'
const sandboxUrl = (inboxId: string) => `https://sandbox.api.mailtrap.io/api/send/${encodeURIComponent(inboxId)}`

function sender(): { email: string; name?: string } {
  const raw = process.env.MAIL_FROM?.trim()
  if (!raw) throw new Error('MAIL_FROM is not set (for example: Belluxe Studios <hello@yourdomain.com>).')
  const m = raw.match(/^"?([^"<]*?)"?\s*<([^<>\s]+)>$/)
  return m ? { email: m[2], name: m[1].trim() || undefined } : { email: raw }
}

const mailtrapMail: Mail = {
  async send({ to, subject, html, text, kind }) {
    const token = process.env.MAILTRAP_API_TOKEN
    if (!token) throw new Error('MAILTRAP_API_TOKEN is not set. Add it to the environment (see .env.example and docs/going-live.md).')
    const inboxId = process.env.MAILTRAP_INBOX_ID

    const request = () => fetch(inboxId ? sandboxUrl(inboxId) : SEND_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}`, 'Api-Token': token },
      body: JSON.stringify({ from: sender(), to: [{ email: to }], subject, html, text, category: kind }),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    })
    // One paid order sends two or three emails at once, and Mailtrap's sandbox (and sending API) answers 429 when mail
    // arrives faster than the plan allows. Wait as long as it asks (Retry-After), or a growing pause, and try again.
    let res = await request()
    for (let attempt = 1; res.status === 429 && attempt <= 4; attempt++) {
      const asked = Number(res.headers.get('retry-after'))
      await new Promise(r => setTimeout(r, Math.min(10_000, Number.isFinite(asked) && asked > 0 ? asked * 1000 : 1200 * attempt)))
      res = await request()
    }
    const json = (await res.json().catch(() => null)) as { success?: boolean; errors?: unknown; message?: string } | null
    if (!res.ok || json?.success === false) {
      const why = Array.isArray(json?.errors) ? json.errors.join('; ') : (json?.message ?? res.statusText)
      throw new Error(`Mailtrap ${res.status}: ${why}`)
    }
  },

  async outbox() {
    return [] // live mail has no local outbox: use the Mailtrap dashboard
  },
}

export default mailtrapMail
