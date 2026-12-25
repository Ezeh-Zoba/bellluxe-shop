// Countries an admin can add as a market, with the currency each normally uses. The admin can pick another supported
// currency when adding one (for example a country that trades in US dollars). Pure data, no imports.

/** [ISO 3166 code, name, usual currency] */
const ROWS: readonly (readonly [string, string, string])[] = [
  ['NG', 'Nigeria', 'NGN'], ['GH', 'Ghana', 'GHS'], ['ZA', 'South Africa', 'ZAR'], ['KE', 'Kenya', 'KES'], ['UG', 'Uganda', 'UGX'],
  ['TZ', 'Tanzania', 'TZS'], ['RW', 'Rwanda', 'RWF'], ['SN', 'Senegal', 'XOF'], ['CI', 'Ivory Coast', 'XOF'], ['CM', 'Cameroon', 'XAF'],
  ['EG', 'Egypt', 'EGP'], ['MA', 'Morocco', 'MAD'],
  ['GB', 'United Kingdom', 'GBP'], ['IE', 'Ireland', 'EUR'], ['FR', 'France', 'EUR'], ['DE', 'Germany', 'EUR'], ['ES', 'Spain', 'EUR'],
  ['IT', 'Italy', 'EUR'], ['NL', 'Netherlands', 'EUR'], ['BE', 'Belgium', 'EUR'], ['PT', 'Portugal', 'EUR'], ['SE', 'Sweden', 'SEK'],
  ['NO', 'Norway', 'NOK'], ['DK', 'Denmark', 'DKK'], ['CH', 'Switzerland', 'CHF'], ['PL', 'Poland', 'PLN'],
  ['US', 'United States', 'USD'], ['CA', 'Canada', 'CAD'], ['MX', 'Mexico', 'MXN'], ['BR', 'Brazil', 'BRL'], ['JM', 'Jamaica', 'JMD'],
  ['AU', 'Australia', 'AUD'], ['NZ', 'New Zealand', 'NZD'], ['AE', 'United Arab Emirates', 'AED'], ['SA', 'Saudi Arabia', 'SAR'],
  ['QA', 'Qatar', 'QAR'], ['IN', 'India', 'INR'], ['SG', 'Singapore', 'SGD'], ['MY', 'Malaysia', 'MYR'], ['HK', 'Hong Kong', 'HKD'],
  ['JP', 'Japan', 'JPY'], ['CN', 'China', 'CNY'], ['KR', 'South Korea', 'KRW'],
]

export type Country = { code: string; name: string; currency: string }

export const COUNTRIES: readonly Country[] = ROWS.map(([code, name, currency]) => ({ code, name, currency }))

const BY_CODE = new Map(COUNTRIES.map(c => [c.code, c]))
const BY_NAME = new Map<string, string>([
  ...COUNTRIES.map(c => [c.name.toLowerCase(), c.code] as const),
  // Names people type in an address that differ from the list above.
  ['usa', 'US'], ['united states of america', 'US'], ['uk', 'GB'], ['great britain', 'GB'], ['england', 'GB'], ['scotland', 'GB'], ['wales', 'GB'],
  ['northern ireland', 'GB'], ['cote d\u2019ivoire', 'CI'], ['south korea', 'KR'], ['uae', 'AE'],
])

export const countryByCode = (code: unknown): Country | undefined => (typeof code === 'string' ? BY_CODE.get(code) : undefined)

/** A country, as an ISO code ("GB", "gb", "UK") or a name ("United Kingdom"), to its ISO code in this list. */
export function countryCode(value: unknown): string | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return null
  const upper = raw.toUpperCase()
  if (upper === 'UK') return 'GB'
  if (BY_CODE.has(upper)) return upper
  return BY_NAME.get(raw.toLowerCase()) ?? null
}
