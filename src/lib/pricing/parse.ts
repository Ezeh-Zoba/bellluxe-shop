// Validation for the market prices and market settings an admin submits. Pure, so it can be tested on its own;
// the admin server actions call it and add the admin check and the database write.
import { countryByCode } from './countries'
import { BUILT_IN_MARKETS, HOME_MARKET, MAX_CUSTOM_MARKETS, enabledMarkets, marketCodes, type MarketCode, type MarketPrices, type MarketsConfig, type MarketsInput } from './markets'
import { isCurrencyCode } from './money'

export const MAX_MARKET_PRICE = 10_000_000

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The markets whose prices an admin types per product: every configured market except Nigeria (its price is the product's own). */
export const pricedMarkets = (config: MarketsConfig): MarketCode[] => marketCodes(config).filter(code => code !== HOME_MARKET)

type Amount = { ok: true; value: number | null } | { ok: false; error: string }

/** "119.99", "1,200", "$40", 40 -> a number with at most two decimals. Empty -> null. Anything else is an error. */
export function parseAmount(raw: unknown): Amount {
  if (raw == null) return { ok: true, value: null }
  const text = typeof raw === 'number' ? (Number.isFinite(raw) ? String(raw) : 'x') : typeof raw === 'string' ? raw.trim().replace(/[,\s$£€]|CA\$/gi, '') : 'x'
  if (text === '') return { ok: true, value: null }
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { ok: false, error: 'Enter an amount such as 119.99, with at most two decimals.' }
  const n = Math.round(Number(text) * 100) / 100
  if (n < 0.01) return { ok: false, error: 'The price must be more than zero.' }
  if (n > MAX_MARKET_PRICE) return { ok: false, error: 'That price is too large.' }
  return { ok: true, value: n }
}

/**
 * One product's prices in the markets in `allowed`, from form input:
 *   { US: { price: '119.99', previousPrice: '', available: true }, GB: { ... } }
 * A market with no price is simply not stored (it means "not sold there"). `available: false` keeps a typed price
 * but switches the market off for this product. Markets not in `allowed` are ignored. Error keys are
 * `<prefix>.<market>.price` / `.previousPrice`.
 */
export function parseMarketPrices(raw: unknown, allowed: readonly MarketCode[], prefix = 'markets'): { value: MarketPrices; errors: Record<string, string> } {
  const value: MarketPrices = {}
  const errors: Record<string, string> = {}
  if (raw == null) return { value, errors }
  if (!isRecord(raw)) return { value, errors: { [prefix]: 'Market prices must be a list.' } }
  for (const code of allowed) {
    if (code === HOME_MARKET || !Object.hasOwn(raw, code)) continue
    const row = raw[code]
    if (row == null) continue
    if (!isRecord(row)) { errors[`${prefix}.${code}.price`] = 'Enter a price.'; continue }
    const price = parseAmount(row.price)
    const previous = parseAmount(row.previousPrice)
    if (!price.ok) errors[`${prefix}.${code}.price`] = price.error
    if (!previous.ok) errors[`${prefix}.${code}.previousPrice`] = previous.error
    if (!price.ok || !previous.ok) continue
    if (price.value === null) {
      if (previous.value !== null) errors[`${prefix}.${code}.price`] = 'Enter the price as well as the previous price.'
      continue
    }
    if (previous.value !== null && previous.value <= price.value) { errors[`${prefix}.${code}.previousPrice`] = 'The previous price must be higher than the current price.'; continue }
    value[code] = {
      price: price.value,
      ...(previous.value !== null ? { previousPrice: previous.value } : {}),
      ...(row.available === false ? { available: false } : {}),
    }
  }
  return { value, errors }
}

/**
 * The prices to store after an edit: what was typed for the markets that could be edited, plus every saved price the
 * form could not show (for example a country an admin removed, kept so adding it back restores its prices).
 */
export function mergeMarketPrices(existing: MarketPrices | undefined, typed: MarketPrices, editable: readonly MarketCode[]): MarketPrices | undefined {
  const kept: MarketPrices = {}
  for (const [code, price] of Object.entries(existing ?? {})) if (!editable.includes(code)) kept[code] = price
  const merged = { ...kept, ...typed }
  return Object.keys(merged).length ? merged : undefined
}

/**
 * Market settings from the admin form: which countries are on, the currency of each added country, and the default.
 *   { defaultMarket: 'GH', markets: { US: { enabled: true }, GH: { enabled: true, currency: 'GHS' } } }
 * Built-in countries keep their fixed currency; Nigeria is never in the form. An added country must be in the country
 * list and use a supported currency.
 */
export function parseMarketsInput(raw: unknown): { value: MarketsInput; errors: Record<string, string> } {
  const errors: Record<string, string> = {}
  const input = isRecord(raw) ? raw : {}
  const rows = isRecord(input.markets) ? input.markets : {}
  const markets: NonNullable<MarketsInput['markets']> = {}
  let custom = 0
  for (const code of Object.keys(rows)) {
    if (code === HOME_MARKET) continue
    const row = rows[code]
    const enabled = isRecord(row) && row.enabled === true
    if (BUILT_IN_MARKETS.includes(code)) { markets[code] = { enabled }; continue }
    if (!countryByCode(code)) { errors[`markets.${code}`] = 'That country is not in the list.'; continue }
    const currency = isRecord(row) ? row.currency : undefined
    if (!isCurrencyCode(currency)) { errors[`markets.${code}.currency`] = 'Choose a currency from the list.'; continue }
    if (++custom > MAX_CUSTOM_MARKETS) { errors.markets = `You can add up to ${MAX_CUSTOM_MARKETS} extra countries.`; break }
    markets[code] = { enabled, currency }
  }
  const wanted = input.defaultMarket
  if (wanted !== undefined && (typeof wanted !== 'string' || (wanted !== HOME_MARKET && !Object.hasOwn(markets, wanted)))) errors.defaultMarket = 'Choose one of the listed markets.'
  else if (typeof wanted === 'string' && wanted !== HOME_MARKET && markets[wanted]?.enabled !== true) errors.defaultMarket = 'The default market must be switched on.'
  return { value: { defaultMarket: typeof wanted === 'string' && !errors.defaultMarket ? wanted : HOME_MARKET, markets }, errors }
}

/** Keeps the product-list "missing a price" logic in one place: enabled markets other than Nigeria. */
export const enabledAbroad = (config: MarketsConfig): MarketCode[] => enabledMarkets(config).filter(code => code !== HOME_MARKET)
