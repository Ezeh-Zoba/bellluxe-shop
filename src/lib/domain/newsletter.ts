// Newsletter: subscribe (with the single-use first-order discount code), unsubscribe, and broadcast.
//
// subscribe() is idempotent: an address that is already subscribed gets { ok: true, already: true } and
// no second code (its unused code may be re-emailed, at most once per 10 minutes per address). `already` is for the admin
// only: the public form and /api/newsletter never reveal it, so nobody can test whether an address is on the list. A brand-new address gets a code like BELL5-XXXXXX
// (percent = settings.newsletterDiscountPercent), locked to that email, single use, first order only, and a
// newsletter-welcome email carrying it. The code is only ever emailed, never returned to the caller.
import { getDb } from '@/lib/services'
import type { Db } from '@/lib/services'
import { htmlToText, sanitizeEmailHtml } from '@/lib/emails/sanitize'
import { trySendEmail } from '@/lib/emails/send'
import type { Discount, StoreSettings, Subscriber } from '@/lib/types'
import { defer } from './defer'
import { withLock } from './lock'
import { rateLimit } from './rate-limit'
import { unsubscribeUrl } from './unsubscribe'
import { clone, errorMessage, isValidEmail, normalizeEmail, nowIso, randomCode, stripUndefined } from './util'
import { cleanText } from './validation'

export type SubscribeInput = { email: string; source: Subscriber['source'] }
/** The welcome code is NEVER returned: it is emailed to the address, which proves the subscriber owns it. */
export type SubscribeResult = { ok: true; already?: boolean } | { ok: false; error: string }
export type SendNewsletterResult = { ok: true; recipients: number } | { ok: false; error: string }

export const SUBSCRIBER_SOURCES: readonly Subscriber['source'][] = ['popup', 'footer', 'checkout', 'admin']

const percentOf = (settings: StoreSettings): number => {
  const p = Number(settings.newsletterDiscountPercent)
  return Number.isFinite(p) && p > 0 && p <= 100 ? p : 5
}

async function createWelcomeDiscount(db: Db, email: string, settings: StoreSettings): Promise<string> {
  const percent = percentOf(settings)
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = `BELL${Math.round(percent)}-${randomCode(6)}`
    if (await db.getDiscount(code)) continue // astronomically unlikely, but codes must be unique
    const discount: Discount = stripUndefined({
      code,
      type: 'percent' as const,
      value: percent,
      email,
      singleUse: true,
      firstOrderOnly: true,
      redeemed: false,
      source: 'newsletter' as const,
    })
    await db.saveDiscount(discount)
    return code
  }
  throw new Error('could not generate a unique discount code')
}

/** An existing welcome code that can still be used by this address, if any. */
async function usableCode(db: Db, code: string | undefined, email: string): Promise<string | undefined> {
  if (!code) return undefined
  const d = await db.getDiscount(code)
  if (!d || d.redeemed || normalizeEmail(d.email) !== email) return undefined
  if (d.expiresAt && Date.parse(d.expiresAt) < Date.now()) return undefined
  return d.code
}

// One welcome email per address per cooldown. The count lives in the database (the shared rate-limit store, keyed by a hash of
// the address), so it holds across Vercel's many server instances: a form cannot be used to flood someone's inbox.
const RESEND_COOLDOWN_MS = 10 * 60_000
async function resendAllowed(email: string): Promise<boolean> {
  return (await rateLimit(`newsletter-welcome:${email}`, 1, RESEND_COOLDOWN_MS)).ok
}

export async function subscribe(input: SubscribeInput): Promise<SubscribeResult> {
  const email = normalizeEmail(input?.email)
  if (!isValidEmail(email)) return { ok: false, error: 'Enter a valid email address.' }
  const source: Subscriber['source'] = SUBSCRIBER_SOURCES.includes(input?.source) ? input.source : 'footer'

  try {
    return await withLock(`subscribe:${email}`, async (): Promise<SubscribeResult> => {
      const db = await getDb()
      const existing = await db.getSubscriber(email)
      const settings = await db.getSettings()
      const percent = percentOf(settings)
      const sendWelcome = (code: string | undefined) =>
        defer(`newsletter-welcome:${email}`, () => trySendEmail('newsletter-welcome', email, { code, percent, unsubscribeUrl: unsubscribeUrl(email) }))

      if (existing && !existing.unsubscribed) {
        // Already on the list: say so, and re-send the (still unused) code to the address owner if they lost it.
        // Throttled per address so the form cannot be used to flood someone's inbox.
        const code = await usableCode(db, existing.discountCode, email)
        if (code && (await resendAllowed(email))) await sendWelcome(code)
        return { ok: true, already: true }
      }

      if (existing) {
        // Returning subscriber: switch them back on, never mint a second welcome code. If their original
        // code is still unused, email it to the address owner again (not returned in the response).
        await db.saveSubscriber({ ...clone(existing), unsubscribed: false, subscribedAt: nowIso() })
        await sendWelcome(await usableCode(db, existing.discountCode, email))
        await resendAllowed(email) // start the cooldown
        return { ok: true }
      }

      const code = await createWelcomeDiscount(db, email, settings)
      await db.saveSubscriber(stripUndefined({ email, source, discountCode: code, subscribedAt: nowIso(), unsubscribed: false }))
      await sendWelcome(code)
      await resendAllowed(email) // start the cooldown
      return { ok: true }
    })
  } catch (e) {
    console.error(`[newsletter] subscribe failed: ${errorMessage(e)}`)
    return { ok: false, error: 'We could not subscribe you right now. Please try again.' }
  }
}

/** Switch an address off the mailing list. Idempotent; unknown addresses succeed silently. */
export async function unsubscribe(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const e = normalizeEmail(email)
  if (!isValidEmail(e)) return { ok: false, error: 'That email address is not valid.' }
  const db = await getDb()
  const sub = await db.getSubscriber(e)
  if (sub && !sub.unsubscribed) await db.saveSubscriber({ ...clone(sub), unsubscribed: true })
  return { ok: true }
}

const BATCH = 10

/**
 * Email a saved newsletter to every subscriber who has not unsubscribed. Each mail carries a personal,
 * signed unsubscribe link. The newsletter is marked sent BEFORE sending so a double click can never send
 * it twice; if literally nothing could be delivered it is put back to draft so it can be retried.
 * For very large lists move this to a queue/cron: it runs inside one request.
 */
export async function sendNewsletter(id: string): Promise<SendNewsletterResult> {
  if (typeof id !== 'string' || !id.trim()) return { ok: false, error: 'Newsletter not found.' }

  return withLock(`newsletter:${id}`, async (): Promise<SendNewsletterResult> => {
    const db = await getDb()
    const found = (await db.listNewsletters()).find(n => n.id === id)
    if (!found) return { ok: false, error: 'Newsletter not found.' }
    if (found.status === 'sent') return { ok: false, error: 'This newsletter has already been sent.' }

    const subject = cleanText(found.subject)
    if (!subject) return { ok: false, error: 'Add a subject before sending.' }
    const bodyHtml = sanitizeEmailHtml(found.body ?? '')
    if (!htmlToText(bodyHtml) && !/<img\b/i.test(bodyHtml)) return { ok: false, error: 'Add some content before sending.' }

    const recipients = (await db.listSubscribers()).filter(s => !s.unsubscribed && isValidEmail(normalizeEmail(s.email)))
    if (recipients.length === 0) return { ok: false, error: 'There are no active subscribers to send to yet.' }

    const sent = { ...clone(found), status: 'sent' as const, sentAt: nowIso(), recipientCount: recipients.length }
    await db.saveNewsletter(sent)

    let delivered = 0
    for (let i = 0; i < recipients.length; i += BATCH) {
      const results = await Promise.all(
        recipients.slice(i, i + BATCH).map(s =>
          trySendEmail('newsletter', s.email, { subject, preview: found.preview, bodyHtml, unsubscribeUrl: unsubscribeUrl(s.email) }),
        ),
      )
      delivered += results.filter(Boolean).length
    }

    if (delivered === 0) {
      const { sentAt: _sentAt, recipientCount: _count, ...rest } = sent
      await db.saveNewsletter({ ...rest, status: 'draft' })
      return { ok: false, error: 'No emails could be delivered, so nothing was sent. Please try again shortly.' }
    }
    if (delivered !== recipients.length) await db.saveNewsletter({ ...sent, recipientCount: delivered })
    return { ok: true, recipients: delivered }
  })
}
