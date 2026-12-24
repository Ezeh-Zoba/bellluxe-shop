// Markets: the four places the store sells to, and the currency each one is priced in.
// Pure TypeScript with no imports, so the browser, the server and the tests all share it.
//
// One market per currency keeps the model simple: NG -> NGN, US -> USD, CA -> CAD, GB -> GBP. The currency is
// always derived from the market (never stored per request, never accepted from the browser).

export const MARKET_CODES = ['NG', 'US', 'CA', 'GB'] as const
export type MarketCode = (typeof MARKET_CODES)[number]

export const CURRENCY_CODES = ['NGN', 'USD', 'CAD', 'GBP'] as const
export type CurrencyCode = (typeof CURRENCY_CODES)[number]

/** Cookie holding the shopper's own choice (one year). Readable by the browser; holds no personal data. */
export const MARKET_COOKIE = 'bl_market'
/** Cookie set by src/proxy.ts from the visitor's IP country. A suggestion only, never a choice. */
export const GEO_COOKIE = 'bl_geo'

export const CURRENCY_OF: Record<MarketCode, CurrencyCode> = { NG: 'NGN', US: 'USD', CA: 'CAD', GB: 'GBP' }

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
}

export type MarketsConfig = { defaultMarket: MarketCode; markets: Record<MarketCode, MarketConfig> }

/** What an admin saves (in StoreSettings.markets): only the parts they changed. Missing parts use the defaults. */
export type MarketsInput = {
  defaultMarket?: string
  markets?: Partial<Record<string, Partial<Pick<MarketConfig, 'enabled' | 'delivery' | 'payment'>>>>
}

/**
 * Only Nigeria is on until an admin enables another market in Admin > Market settings, so a fresh install,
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

export const isMarketCode = (v: unknown): v is MarketCode => typeof v === 'string' && (MARKET_CODES as readonly string[]).includes(v)

const COUNTRY_NAMES: Record<string, MarketCode> = {
  nigeria: 'NG',
  'united states': 'US', 'united states of america': 'US', usa: 'US',
  canada: 'CA',
  'united kingdom': 'GB', uk: 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB',
}

/**
 * A country, as an ISO 3166 code ("GB") or the name saved in an address ("United Kingdom"), to its market.
 * Countries the store does not sell to have no market (callers fall back to Nigeria).
 */
export function marketForCountry(country: unknown): MarketCode | null {
  const raw = typeof country === 'string' ? country.trim() : ''
  if (!raw) return null
  const code = raw.toUpperCase()
  if (isMarketCode(code)) return code
  return Object.hasOwn(COUNTRY_NAMES, raw.toLowerCase()) ? COUNTRY_NAMES[raw.toLowerCase()] : null
}

/** Merge what is saved over the defaults. Nigeria can never be switched off; the default market must be enabled. */
export function normalizeMarkets(raw?: MarketsInput | null): MarketsConfig {
  const markets = {} as Record<MarketCode, MarketConfig>
  for (const code of MARKET_CODES) {
    const base = DEFAULT_MARKETS.markets[code]
    const saved = raw?.markets?.[code]
    markets[code] = {
      ...base,
      enabled: code === 'NG' ? true : typeof saved?.enabled === 'boolean' ? saved.enabled : base.enabled,
      // Nigeria is always sold by delivery zone and paid online; the other markets pick from the allowed values.
      delivery: code === 'NG' ? 'zones' : saved?.delivery === 'zones' || saved?.delivery === 'quote' ? saved.delivery : base.delivery,
      payment: code === 'NG' ? 'paystack' : saved?.payment === 'paystack' || saved?.payment === 'manual' ? saved.payment : base.payment,
    }
  }
  const wanted = raw?.defaultMarket
  const defaultMarket = isMarketCode(wanted) && markets[wanted].enabled ? wanted : 'NG'
  return { defaultMarket, markets }
}

export const enabledMarkets = (config: MarketsConfig): MarketCode[] => MARKET_CODES.filter(code => config.markets[code].enabled)

/** A market code from untrusted input (cookie, request body), accepted only when that market is enabled. */
export function resolveMarket(config: MarketsConfig, value: unknown): MarketCode | null {
  return isMarketCode(value) && config.markets[value].enabled ? value : null
}
