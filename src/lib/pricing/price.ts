// The one place that knows how a product is priced in a market. Pages, the bag and the admin ask here;
// nothing converts one currency into another, so a product with no price in a market is simply not sold there.
import { fromMinor, toMinor } from './money'
import { DEFAULT_MARKETS, HOME_MARKET, currencyOf, type CurrencyCode, type MarketCode, type MarketPrices, type MarketsConfig } from './markets'

/** The parts of a product that decide its price. The catalogue `Product` satisfies this. */
export type PricedProduct = {
  /** The Nigerian price in whole naira. It predates markets, so it stays the NG price. */
  price: number
  previousPrice?: number | null
  /** Per-market prices. A market with no entry is not sold, except NG which falls back to `price`. */
  markets?: MarketPrices | null
}

export type Price = { amount: number; previousAmount: number | null; currency: CurrencyCode }

const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0

/** A struck-through "was" price only means something when it is higher than the price. */
const was = (previous: unknown, amount: number): number | null => (positive(previous) && previous > amount ? previous : null)

/**
 * What the product costs in `market`, or null when it is not sold there (market not configured, no price saved,
 * or switched off). Never zero, never converted from another market. `config` supplies the market's currency;
 * without it the built-in four markets are known.
 */
export function priceFor(product: PricedProduct, market: MarketCode, config: MarketsConfig = DEFAULT_MARKETS): Price | null {
  const currency = currencyOf(config, market)
  if (!currency) return null
  const saved = Object.hasOwn(product.markets ?? {}, market) ? product.markets?.[market] : undefined
  if (saved?.available === false) return null
  if (saved && positive(saved.price)) return { amount: saved.price, previousAmount: was(saved.previousPrice, saved.price), currency }
  // Nigeria falls back to the original single price, so catalogues saved before markets existed need no change.
  if (market === HOME_MARKET && Number.isFinite(product.price)) return { amount: product.price, previousAmount: was(product.previousPrice, product.price), currency }
  return null
}

export const isSellable = (product: PricedProduct, market: MarketCode, config: MarketsConfig = DEFAULT_MARKETS): boolean => priceFor(product, market, config) !== null

/**
 * The product as shoppers in `market` see it: `price` and `previousPrice` hold that market's amounts, so code that
 * reads `.price` keeps working. Returns null when it is not sold there. For Nigeria the very same object comes back
 * when nothing differs, so the Nigerian storefront is untouched.
 */
export function inMarket<T extends PricedProduct>(product: T, market: MarketCode, config: MarketsConfig = DEFAULT_MARKETS): T | null {
  const p = priceFor(product, market, config)
  if (!p) return null
  if (market === HOME_MARKET && !product.markets?.[HOME_MARKET]) return product // the legacy Nigerian price: nothing to change
  return { ...product, price: p.amount, previousPrice: p.previousAmount }
}

/** Price of `qty` units, exact to the cent. */
export const lineTotal = (unit: number, qty: number): number => fromMinor(toMinor(unit) * qty)

/** Sum of lines, exact to the cent. */
export const sumLines = (lines: readonly { unit: number; qty: number }[]): number => fromMinor(lines.reduce((n, l) => n + toMinor(l.unit) * l.qty, 0))

export type CartLine = { product: PricedProduct; qty: number }
export type CartTotals = {
  market: MarketCode
  currency: CurrencyCode | null
  subtotal: number
  /** Lines that are priced in this market. */
  lines: { index: number; unit: number; qty: number; total: number }[]
  /** Indexes of lines whose product is not sold in this market. They are left out of the subtotal. */
  unavailable: number[]
}

/** Totals for a bag in one market. Items not sold there are reported, never priced at another market's amount. */
export function cartTotals(cart: readonly CartLine[], market: MarketCode, config: MarketsConfig = DEFAULT_MARKETS): CartTotals {
  const lines: CartTotals['lines'] = []
  const unavailable: number[] = []
  cart.forEach((l, index) => {
    const p = priceFor(l.product, market, config)
    if (!p) unavailable.push(index)
    else lines.push({ index, unit: p.amount, qty: l.qty, total: lineTotal(p.amount, l.qty) })
  })
  return { market, currency: currencyOf(config, market), subtotal: sumLines(lines), lines, unavailable }
}
