// Signed unsubscribe links for newsletter footers. The token is an HMAC of the (lowercased) email, so a
// link only works for the address it was issued for and cannot be forged for someone else.
//
// Set NEWSLETTER_SECRET (any long random string) in production. Without it a fixed development key is
// used, which is fine locally but means anyone could forge links, so a warning is logged once.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { normalizeEmail, siteUrl } from './util'

const DEV_SECRET = 'belluxe-dev-only-newsletter-secret'
let warned = false

function secret(): string {
  const configured = process.env.NEWSLETTER_SECRET
  if (configured) return configured
  if (process.env.NODE_ENV === 'production' && !warned) {
    warned = true
    console.warn('[newsletter] NEWSLETTER_SECRET is not set: unsubscribe links are signed with a development key.')
  }
  return DEV_SECRET
}

export function unsubscribeToken(email: string): string {
  return createHmac('sha256', secret()).update(normalizeEmail(email)).digest('base64url')
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  if (typeof token !== 'string' || !token) return false
  const expected = Buffer.from(unsubscribeToken(email))
  const given = Buffer.from(token)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

/** Absolute (when NEXT_PUBLIC_SITE_URL is set) one-click unsubscribe URL for an address. */
export function unsubscribeUrl(email: string): string {
  const e = normalizeEmail(email)
  return `${siteUrl()}/api/newsletter/unsubscribe?email=${encodeURIComponent(e)}&token=${unsubscribeToken(e)}`
}
