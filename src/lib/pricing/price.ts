// The one place that knows how a product is priced in a market. Pages, the bag and the admin ask here;
// nothing converts one currency into another, so a product with no price in a market is simply not sold there.
import { fromMinor, toMinor } from './money'
import { CURRENCY_OF, type CurrencyCode, type MarketCode, type MarketPrices } from './markets'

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
 * What the product costs in `market`, or null when it is not sold there (no price saved, or switched off).
 * Never zero, never converted from another market.
 */
export function priceFor(product: PricedProduct, market: MarketCode): Price | null {
  const saved = product.markets?.[market]
  if (saved?.available === false) return null
  const currency = CURRENCY_OF[market]
  if (saved && positive(saved.price)) return { amount: saved.price, previousAmount: was(saved.previousPrice, saved.price), currency }
  // Nigeria falls back to the original single price, so catalogues saved before markets existed need no change.
  if (market === 'NG' && Number.isFinite(product.price)) return { amount: product.price, previousAmount: was(product.previousPrice, product.price), currency }
  return null
}

export const isSellable = (product: PricedProduct, market: MarketCode): boolean => priceFor(product, market) !== null

/**
 * The product as shoppers in `market` see it: `price` and `previousPrice` hold that market's amounts, so code that
 * reads `.price` keeps working. Returns null when it is not sold there. For Nigeria the very same object comes back
 * when nothing differs, so the Nigerian storefront is untouched.
 */
export function inMarket<T extends PricedProduct>(product: T, market: MarketCode): T | null {
  const p = priceFor(product, market)
  if (!p) return null
  if (market === 'NG' && !product.markets?.NG) return product // the legacy Nigerian price: nothing to change
  return { ...product, price: p.amount, previousPrice: p.previousAmount }
}

/** Price of `qty` units, exact to the cent. */
export const lineTotal = (unit: number, qty: number): number => fromMinor(toMinor(unit) * qty)

/** Sum of lines, exact to the cent. */
export const sumLines = (lines: readonly { unit: number; qty: number }[]): number => fromMinor(lines.reduce((n, l) => n + toMinor(l.unit) * l.qty, 0))

export type CartLine = { product: PricedProduct; qty: number }
export type CartTotals = {
  market: MarketCode
  currency: CurrencyCode
  subtotal: number
  /** Lines that are priced in this market. */
  lines: { index: number; unit: number; qty: number; total: number }[]
  /** Indexes of lines whose product is not sold in this market. They are left out of the subtotal. */
  unavailable: number[]
}

/** Totals for a bag in one market. Items not sold there are reported, never priced at another market's amount. */
export function cartTotals(cart: readonly CartLine[], market: MarketCode): CartTotals {
  const lines: CartTotals['lines'] = []
  const unavailable: number[] = []
  cart.forEach((l, index) => {
    const p = priceFor(l.product, market)
    if (!p) unavailable.push(index)
    else lines.push({ index, unit: p.amount, qty: l.qty, total: lineTotal(p.amount, l.qty) })
  })
  return { market, currency: CURRENCY_OF[market], subtotal: sumLines(lines), lines, unavailable }
}
