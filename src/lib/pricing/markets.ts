// Markets: the places the store sells to, and the currency each one is priced in.
// Pure TypeScript, so the browser, the server and the tests all share it.
//
// A market is a country (ISO code, e.g. "US") with one currency. Four are built in (Nigeria, US, Canada, UK);
// an admin can add more from the list in countries.ts (Admin > Markets). The currency of a market is part of its
// configuration and is never accepted from a shopper's request.
import { COUNTRIES, countryByCode, countryCode } from './countries'
import { isCurrencyCode, type CurrencyCode } from './money'

export type { CurrencyCode }
/** An ISO 3166 country code from countries.ts, such as "NG". */
export type MarketCode = string

/** The home market. Always on, delivered by zone, paid online. Everything else is optional. */
export const HOME_MARKET: MarketCode = 'NG'
export const BUILT_IN_MARKETS: readonly MarketCode[] = ['NG', 'US', 'CA', 'GB']
/** More than this many extra countries is almost certainly a mistake, and keeps the settings document small. */
export const MAX_CUSTOM_MARKETS = 30

/** Cookie holding the shopper's own choice (one year). Readable by the browser; holds no personal data. */
export const MARKET_COOKIE = 'bl_market'
/** Cookie set by src/proxy.ts from the visitor's IP country. A suggestion only, never a choice. */
export const GEO_COOKIE = 'bl_geo'

/** What a product costs in one market. The price is entered by an admin; it is never converted from another market. */
export type MarketPrice = {
  price: number
  /** The price before a sale, shown struck through. Only used when it is higher than `price`. */
  previousPrice?: number | null
  /** false = the product is not sold in this market even if a price is saved. Absent = sold. */
  available?: boolean
}
export type MarketPrices = Partial<Record<MarketCode, MarketPrice>>

export type DeliveryMode = 'zones' | 'quote'
export type PaymentMethod = 'paystack' | 'manual'

export type MarketConfig = {
  enabled: boolean
  currency: CurrencyCode
  /** Country name shown in the selector. */
  name: string
  /** 'zones' = fixed Nigerian delivery zones. 'quote' = the delivery fee is quoted per order. */
  delivery: DeliveryMode
  /** 'paystack' = pay online. 'manual' = the customer is sent payment instructions after the quote. */
  payment: PaymentMethod
  /** Added by an admin (not one of the built-in four), so it can be removed again. */
  custom?: boolean
}

export type MarketsConfig = { defaultMarket: MarketCode; markets: Record<MarketCode, MarketConfig> }

/** What an admin saves (in StoreSettings.markets). Missing parts use the defaults. */
export type MarketsInput = {
  defaultMarket?: string
  markets?: Record<string, { enabled?: boolean; delivery?: string; payment?: string; /** Only read for countries added by an admin. */ currency?: string }>
}

/**
 * Only Nigeria is on until an admin enables another market in Admin > Markets, so a fresh install,
 * and every store that has not set prices abroad yet, looks exactly as it did before markets existed.
 */
export const DEFAULT_MARKETS: MarketsConfig = {
  defaultMarket: 'NG',
  markets: {
    NG: { enabled: true, currency: 'NGN', name: 'Nigeria', delivery: 'zones', payment: 'paystack' },
    US: { enabled: false, currency: 'USD', name: 'United States', delivery: 'quote', payment: 'manual' },
    CA: { enabled: false, currency: 'CAD', name: 'Canada', delivery: 'quote', payment: 'manual' },
    GB: { enabled: false, currency: 'GBP', name: 'United Kingdom', delivery: 'quote', payment: 'manual' },
  },
}

/** A country code the store knows (it is in the country list). It does not mean the market is on. */
export const isMarketCode = (v: unknown): v is MarketCode => countryByCode(v) !== undefined

/**
 * A country, as an ISO code ("GB") or the name saved in an address ("United Kingdom"), to its code.
 * Countries the store has no entry for have none (callers fall back to the default market).
 */
export const marketForCountry = (country: unknown): MarketCode | null => countryCode(country)

/** Every configured market in display order: Nigeria, the other built-in ones, then the ones an admin added. */
export const marketCodes = (config: MarketsConfig): MarketCode[] => Object.keys(config.markets)

/** Merge what is saved over the defaults. Nigeria can never be switched off; the default market must be enabled. */
export function normalizeMarkets(raw?: MarketsInput | null): MarketsConfig {
  const markets: Record<MarketCode, MarketConfig> = {}
  for (const code of BUILT_IN_MARKETS) {
    const base = DEFAULT_MARKETS.markets[code]
    const saved = Object.hasOwn(raw?.markets ?? {}, code) ? raw?.markets?.[code] : undefined
    markets[code] = {
      ...base,
      enabled: code === HOME_MARKET ? true : typeof saved?.enabled === 'boolean' ? saved.enabled : base.enabled,
      // Nigeria is always sold by delivery zone and paid online; the others pick from the allowed values.
      delivery: code === HOME_MARKET ? 'zones' : saved?.delivery === 'zones' || saved?.delivery === 'quote' ? saved.delivery : base.delivery,
      payment: code === HOME_MARKET ? 'paystack' : saved?.payment === 'paystack' || saved?.payment === 'manual' ? saved.payment : base.payment,
    }
  }
  // Countries an admin added: a known country with a supported currency. Anything else saved is ignored.
  let added = 0
  for (const [code, saved] of Object.entries(raw?.markets ?? {})) {
    if (Object.hasOwn(markets, code) || added >= MAX_CUSTOM_MARKETS) continue
    const country = countryByCode(code)
    if (!country || !isCurrencyCode(saved?.currency)) continue
    markets[code] = { enabled: saved.enabled === true, currency: saved.currency, name: country.name, delivery: 'quote', payment: 'manual', custom: true }
    added++
  }
  const wanted = raw?.defaultMarket
  const defaultMarket = typeof wanted === 'string' && Object.hasOwn(markets, wanted) && markets[wanted].enabled ? wanted : HOME_MARKET
  return { defaultMarket, markets }
}

export const enabledMarkets = (config: MarketsConfig): MarketCode[] => marketCodes(config).filter(code => config.markets[code].enabled)

/** A market code from untrusted input (cookie, request body), accepted only when that market is configured and enabled. */
export function resolveMarket(config: MarketsConfig, value: unknown): MarketCode | null {
  return typeof value === 'string' && Object.hasOwn(config.markets, value) && config.markets[value].enabled ? value : null
}

/** The currency of a configured market, or null when the market is not configured. */
export const currencyOf = (config: MarketsConfig, market: MarketCode): CurrencyCode | null => (Object.hasOwn(config.markets, market) ? config.markets[market].currency : null)

/** Countries an admin can still add: in the list, and not already a market. */
export const addableCountries = (config: MarketsConfig) => COUNTRIES.filter(c => !Object.hasOwn(config.markets, c.code))
