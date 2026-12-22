// Browser-side helpers shared by the popup and the footer signup.
// Posts to POST /api/newsletter (domain `subscribe()`), remembers the outcome in localStorage.

export type NewsletterSource = 'popup' | 'footer' | 'checkout'
export type SubscribeResult = { ok: true; already?: boolean } | { ok: false; error: string }

export const NEWS_KEY = 'belluxe-newsletter'
export const DISMISS_DAYS = 30
const DAY = 24 * 60 * 60 * 1000

export type StoredNewsletter = { state: 'subscribed' | 'dismissed'; at: number }

export function readNewsletter(): StoredNewsletter | null {
  try {
    const raw = localStorage.getItem(NEWS_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<StoredNewsletter> | null
    if (v && (v.state === 'subscribed' || v.state === 'dismissed') && typeof v.at === 'number') return { state: v.state, at: v.at }
  } catch { /* private mode or corrupt value */ }
  return null
}

export function writeNewsletter(value: StoredNewsletter) {
  try { localStorage.setItem(NEWS_KEY, JSON.stringify(value)) } catch { /* ignore */ }
}

/** Subscribed: never again. Dismissed: quiet for DISMISS_DAYS. */
export function isSuppressed(stored: StoredNewsletter | null, now = Date.now()): boolean {
  if (!stored) return false
  if (stored.state === 'subscribed') return true
  return now - stored.at < DISMISS_DAYS * DAY
}

export async function subscribeToNewsletter(email: string, source: NewsletterSource): Promise<SubscribeResult> {
  try {
    const res = await fetch('/api/newsletter', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), source }),
    })
    const data = (await res.json().catch(() => null)) as { ok?: boolean; already?: unknown; error?: unknown } | null
    if (data?.ok === true) {
      return { ok: true, already: data.already === true }
    }
    if (res.status === 429) return { ok: false, error: 'Too many attempts. Please try again in a few minutes.' }
    return { ok: false, error: typeof data?.error === 'string' && data.error ? data.error : 'We could not subscribe you right now. Please try again.' }
  } catch {
    return { ok: false, error: 'Network problem. Check your connection and try again.' }
  }
}
