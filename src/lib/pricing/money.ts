// Money formatting for every currency the store uses. Hand-written (not Intl) so the server and the
// browser always render the same string, which keeps hydration quiet.
import type { CurrencyCode } from './markets'

const SYMBOL: Record<CurrencyCode, string> = { NGN: '\u20A6', USD: '$', CAD: 'CA$', GBP: '\u00A3' }
/** Decimal places shown. Naira is shown whole, as it always has been; the others carry cents or pence. */
const DECIMALS: Record<CurrencyCode, number> = { NGN: 0, USD: 2, CAD: 2, GBP: 2 }

const group = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** "₦45,000", "$119.99", "CA$40.00", "£35.00". Negative amounts read "-$5.00". Non-finite input reads as zero. */
export function formatMoney(amount: number, currency: CurrencyCode): string {
  const n = Number.isFinite(amount) ? amount : 0
  const places = DECIMALS[currency]
  const minor = Math.round(Math.abs(n) * 10 ** places) // whole units (naira) or cents / pence
  const whole = places === 0 ? minor : Math.floor(minor / 10 ** places)
  const frac = places === 0 ? '' : `.${String(minor % 10 ** places).padStart(places, '0')}`
  const negative = n < 0 && minor > 0
  return `${negative ? '-' : ''}${SYMBOL[currency]}${group(String(whole))}${frac}`
}

export const currencySymbol = (currency: CurrencyCode): string => SYMBOL[currency]

/** Exact cents for arithmetic. Totals are added in cents and divided once, so 0.1 + 0.2 never shows as 0.30000000000000004. */
export const toMinor = (amount: number): number => Math.round((Number.isFinite(amount) ? amount : 0) * 100)
export const fromMinor = (minor: number): number => minor / 100
