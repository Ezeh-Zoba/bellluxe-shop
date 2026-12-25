// Money formatting for every currency the store can use. Hand-written (not Intl) so the server and the
// browser always render the same string, which keeps hydration quiet.

export type CurrencyCode = string

type Style = { symbol: string; decimals: number }
const U = (hex: string) => String.fromCharCode(parseInt(hex, 16))
/** The currencies an admin can price in. The symbol goes in front; letters end with a space ("CHF 40.00"). */
const STYLES: Record<string, Style> = {
  NGN: { symbol: U('20A6'), decimals: 0 }, USD: { symbol: '$', decimals: 2 }, CAD: { symbol: 'CA$', decimals: 2 }, GBP: { symbol: U('A3'), decimals: 2 },
  EUR: { symbol: U('20AC'), decimals: 2 }, GHS: { symbol: `GH${U('20B5')}`, decimals: 2 }, ZAR: { symbol: 'R', decimals: 2 }, KES: { symbol: 'KSh ', decimals: 2 },
  UGX: { symbol: 'USh ', decimals: 0 }, TZS: { symbol: 'TSh ', decimals: 2 }, RWF: { symbol: 'RF ', decimals: 0 }, XOF: { symbol: 'CFA ', decimals: 0 },
  XAF: { symbol: 'FCFA ', decimals: 0 }, EGP: { symbol: 'E\u00A3', decimals: 2 }, MAD: { symbol: 'MAD ', decimals: 2 }, SEK: { symbol: 'SEK ', decimals: 2 },
  NOK: { symbol: 'NOK ', decimals: 2 }, DKK: { symbol: 'DKK ', decimals: 2 }, CHF: { symbol: 'CHF ', decimals: 2 }, PLN: { symbol: 'PLN ', decimals: 2 },
  MXN: { symbol: 'MX$', decimals: 2 }, BRL: { symbol: 'R$', decimals: 2 }, JMD: { symbol: 'J$', decimals: 2 }, AUD: { symbol: 'A$', decimals: 2 },
  NZD: { symbol: 'NZ$', decimals: 2 }, AED: { symbol: 'AED ', decimals: 2 }, SAR: { symbol: 'SAR ', decimals: 2 }, QAR: { symbol: 'QAR ', decimals: 2 },
  INR: { symbol: U('20B9'), decimals: 2 }, SGD: { symbol: 'S$', decimals: 2 }, MYR: { symbol: 'RM', decimals: 2 }, HKD: { symbol: 'HK$', decimals: 2 },
  JPY: { symbol: U('A5'), decimals: 0 }, CNY: { symbol: `CN${U('A5')}`, decimals: 2 }, KRW: { symbol: U('20A9'), decimals: 0 },
}

export const SUPPORTED_CURRENCIES: readonly string[] = Object.keys(STYLES)
export const isCurrencyCode = (v: unknown): v is CurrencyCode => typeof v === 'string' && Object.hasOwn(STYLES, v)

const group = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** "₦45,000", "$119.99", "CA$40.00", "£35.00", "CHF 40.00". Negative amounts read "-$5.00". Non-finite input reads as zero. */
export function formatMoney(amount: number, currency: CurrencyCode): string {
  const style = STYLES[currency] ?? { symbol: `${currency} `, decimals: 2 }
  const n = Number.isFinite(amount) ? amount : 0
  const places = style.decimals
  const minor = Math.round(Math.abs(n) * 10 ** places) // whole units (naira) or cents / pence
  const whole = places === 0 ? minor : Math.floor(minor / 10 ** places)
  const frac = places === 0 ? '' : `.${String(minor % 10 ** places).padStart(places, '0')}`
  const negative = n < 0 && minor > 0
  return `${negative ? '-' : ''}${style.symbol}${group(String(whole))}${frac}`
}

export const currencySymbol = (currency: CurrencyCode): string => (STYLES[currency]?.symbol ?? `${currency} `).trim()

/** Exact cents for arithmetic. Totals are added in cents and divided once, so 0.1 + 0.2 never shows as 0.30000000000000004. */
export const toMinor = (amount: number): number => Math.round((Number.isFinite(amount) ? amount : 0) * 100)
export const fromMinor = (minor: number): number => minor / 100
