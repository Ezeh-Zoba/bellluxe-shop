// Cookie consent helpers (browser only; every function is a safe no-op during server rendering).
//
// The visitor's choice lives in a first-party cookie `bl_consent` (so the server can read it too), mirrored to
// localStorage. Analytics or marketing scripts must gate on it:
//
//   import { hasConsent, onConsentChange } from '@/lib/consent'
//   if (hasConsent('analytics')) loadAnalytics()
//   const stop = onConsentChange(() => { if (hasConsent('analytics')) loadAnalytics() })
//
// Essential storage (shopping bag, session, theme, consent itself) never needs consent and is not modelled here.

export type ConsentCategory = 'analytics' | 'marketing'
export type Consent = { v: 1; analytics: boolean; marketing: boolean; at: string }

export const CONSENT_COOKIE = 'bl_consent'
export const CONSENT_STORAGE_KEY = 'bl_consent'
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 365 // 12 months, in seconds

const CHANGE_EVENT = 'bl:consent-change'
const OPEN_EVENT = 'bl:consent-open'
const BANNER_ATTR = 'data-consent-banner'
/** How long the newsletter popup waits behind an undecided banner (ms). */
export const BANNER_GRACE_MS = 10_000

function parse(raw: string | null | undefined): Consent | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<Consent> | null
    if (!value || value.v !== 1 || typeof value.analytics !== 'boolean' || typeof value.marketing !== 'boolean') return null
    return { v: 1, analytics: value.analytics, marketing: value.marketing, at: typeof value.at === 'string' ? value.at : '' }
  } catch {
    return null
  }
}

function readCookie(): string | null {
  const match = document.cookie.split('; ').find(part => part.startsWith(`${CONSENT_COOKIE}=`))
  if (!match) return null
  try { return decodeURIComponent(match.slice(CONSENT_COOKIE.length + 1)) } catch { return null }
}

/** The saved choice, or null when the visitor has not decided yet (or the saved value has expired or is invalid). */
export function readConsent(): Consent | null {
  if (typeof document === 'undefined') return null
  const fromCookie = parse(readCookie())
  if (fromCookie) return fromCookie
  // The cookie is the source of truth (it expires after 12 months); localStorage only covers cookie-blocked setups.
  try {
    const stored = parse(localStorage.getItem(CONSENT_STORAGE_KEY))
    if (stored && stored.at && Date.now() - Date.parse(stored.at) < CONSENT_MAX_AGE * 1000) return stored
  } catch { /* storage unavailable */ }
  return null
}

/** True only when the visitor explicitly allowed this category. No decision means no. */
export function hasConsent(category: ConsentCategory): boolean {
  return readConsent()?.[category] === true
}

/** Save a choice (cookie + localStorage) and notify listeners. */
export function writeConsent(choice: { analytics: boolean; marketing: boolean }): Consent {
  const consent: Consent = { v: 1, analytics: choice.analytics, marketing: choice.marketing, at: new Date().toISOString() }
  if (typeof document === 'undefined') return consent
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(consent))}; Max-Age=${CONSENT_MAX_AGE}; Path=/; SameSite=Lax${secure}`
  try { localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(consent)) } catch { /* storage unavailable */ }
  window.dispatchEvent(new CustomEvent<Consent>(CHANGE_EVENT, { detail: consent }))
  return consent
}

/** Run `callback` whenever the visitor saves a choice (also from another tab). Returns an unsubscribe function. */
export function onConsentChange(callback: (consent: Consent | null) => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const local = () => callback(readConsent())
  const storage = (e: StorageEvent) => { if (e.key === CONSENT_STORAGE_KEY) callback(readConsent()) }
  window.addEventListener(CHANGE_EVENT, local)
  window.addEventListener('storage', storage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, local)
    window.removeEventListener('storage', storage)
  }
}

/** Ask the banner to open its settings panel (used by `CookieSettingsButton`). */
export function openCookieSettings(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_EVENT))
}
export const COOKIE_OPEN_EVENT = OPEN_EVENT
export const COOKIE_BANNER_ATTR = BANNER_ATTR

/**
 * Milliseconds another popup should keep waiting because the consent banner is still undecided and
 * younger than BANNER_GRACE_MS. 0 means nothing is in the way.
 */
export function consentBannerWait(): number {
  if (typeof document === 'undefined') return 0
  const banner = document.querySelector<HTMLElement>(`[${BANNER_ATTR}]`)
  if (!banner) return 0
  const since = Number(banner.dataset.since)
  if (!Number.isFinite(since)) return BANNER_GRACE_MS
  return Math.max(0, BANNER_GRACE_MS - (Date.now() - since))
}
