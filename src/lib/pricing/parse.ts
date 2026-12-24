// Validation for the market prices and market settings an admin submits. Pure, so it can be tested on its own;
// the admin server actions call it and add the admin check and the database write.
import { DEFAULT_MARKETS, MARKET_CODES, isMarketCode, type MarketCode, type MarketPrices, type MarketsInput } from './markets'

/** Markets whose prices an admin enters per product. Nigeria's price is the product's own price field. */
export const PRICED_MARKETS = ['US', 'CA', 'GB'] as const satisfies readonly MarketCode[]
export type PricedMarket = (typeof PRICED_MARKETS)[number]

export const MAX_MARKET_PRICE = 10_000_000

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

type Amount = { ok: true; value: number | null } | { ok: false; error: string }

/** "119.99", "1,200", "$40", 40 -> a number with at most two decimals. Empty -> null. Anything else is an error. */
export function parseAmount(raw: unknown): Amount {
  if (raw == null) return { ok: true, value: null }
  const text = typeof raw === 'number' ? (Number.isFinite(raw) ? String(raw) : 'x') : typeof raw === 'string' ? raw.trim().replace(/[,\s$£]|CA\$/gi, '') : 'x'
  if (text === '') return { ok: true, value: null }
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { ok: false, error: 'Enter an amount such as 119.99, with at most two decimals.' }
  const n = Math.round(Number(text) * 100) / 100
  if (n < 0.01) return { ok: false, error: 'The price must be more than zero.' }
  if (n > MAX_MARKET_PRICE) return { ok: false, error: 'That price is too large.' }
  return { ok: true, value: n }
}

/**
 * One product's prices in the other markets, from form input:
 *   { US: { price: '119.99', previousPrice: '', available: true }, GB: { ... } }
 * A market with no price is simply not stored (it means "not sold there"). `available: false` keeps a typed price
 * but switches the market off for this product. Error keys are `<prefix>.<market>.price` / `.previousPrice`.
 */
export function parseMarketPrices(raw: unknown, prefix = 'markets'): { value: MarketPrices; errors: Record<string, string> } {
  const value: MarketPrices = {}
  const errors: Record<string, string> = {}
  if (raw == null) return { value, errors }
  if (!isRecord(raw)) return { value, errors: { [prefix]: 'Market prices must be a list.' } }
  for (const code of PRICED_MARKETS) {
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

/** Market settings from the admin form: which markets are on, and the default. Only known values are kept. */
export function parseMarketsInput(raw: unknown): { value: MarketsInput; errors: Record<string, string> } {
  const errors: Record<string, string> = {}
  const input = isRecord(raw) ? raw : {}
  const rows = isRecord(input.markets) ? input.markets : {}
  const markets: NonNullable<MarketsInput['markets']> = {}
  for (const code of MARKET_CODES) {
    if (code === 'NG') continue // Nigeria is always on, always sold by delivery zone and paid online
    const row = rows[code]
    markets[code] = { enabled: isRecord(row) && row.enabled === true, delivery: DEFAULT_MARKETS.markets[code].delivery, payment: DEFAULT_MARKETS.markets[code].payment }
  }
  const wanted = input.defaultMarket
  if (wanted !== undefined && !isMarketCode(wanted)) errors.defaultMarket = 'Choose one of the listed markets.'
  else if (isMarketCode(wanted) && wanted !== 'NG' && markets[wanted]?.enabled !== true) errors.defaultMarket = 'The default market must be switched on.'
  return { value: { defaultMarket: isMarketCode(wanted) ? wanted : 'NG', markets }, errors }
}
