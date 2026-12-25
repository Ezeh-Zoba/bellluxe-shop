// Multi-market pricing: formatting, per-market prices, cart totals and market settings.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { money } from '../src/components/money'
import {
  DEFAULT_MARKETS, addableCountries, cartTotals, countryCode, currencyOf, enabledMarkets, formatMoney, inMarket, isSellable, lineTotal, marketForCountry,
  normalizeMarkets, priceFor, resolveMarket, sumLines, type PricedProduct,
} from '../src/lib/pricing'
import { mergeMarketPrices, parseMarketPrices, parseMarketsInput, pricedMarkets } from '../src/lib/pricing/parse'

// The old hand-rolled naira formatter, kept here to prove the Nigerian output did not change.
const oldMoney = (n: number): string => {
  const v = Math.round(Number.isFinite(n) ? n : 0)
  return `${v < 0 ? '-' : ''}\u20A6${Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`
}

const pm = (raw: unknown) => parseMarketPrices(raw, ['US', 'CA', 'GB'])

const tee: PricedProduct = { price: 120000, previousPrice: null, markets: { US: { price: 119.99 }, GB: { price: 95, previousPrice: 120 }, CA: { price: 150, available: false } } }

describe('formatMoney', () => {
  it('matches the old naira formatter for every kind of amount', () => {
    for (const n of [0, 1, 999, 1000, 45000, 120000, 1234567, 0.4, 0.5, 99.5, 12500.49, -1, -45000, -0.4, NaN, Infinity]) {
      assert.equal(money(n), oldMoney(n), String(n))
      assert.equal(formatMoney(n, 'NGN'), oldMoney(n), String(n))
    }
  })
  it('shows each currency with its symbol and two decimals (naira stays whole)', () => {
    assert.equal(formatMoney(119.99, 'USD'), '$119.99')
    assert.equal(formatMoney(40, 'USD'), '$40.00')
    assert.equal(formatMoney(40, 'CAD'), 'CA$40.00')
    assert.equal(formatMoney(35.5, 'GBP'), '\u00A335.50')
    assert.equal(formatMoney(1234567.891, 'USD'), '$1,234,567.89')
    assert.equal(formatMoney(0.05, 'GBP'), '\u00A30.05')
    assert.equal(formatMoney(120000, 'NGN'), '\u20A6120,000')
  })
  it('handles negatives and bad input', () => {
    assert.equal(formatMoney(-5, 'USD'), '-$5.00')
    assert.equal(formatMoney(-0.001, 'USD'), '$0.00')
    assert.equal(formatMoney(NaN, 'GBP'), '\u00A30.00')
  })
})

describe('priceFor', () => {
  it('Nigeria uses the original price field', () => {
    assert.deepEqual(priceFor(tee, 'NG'), { amount: 120000, previousAmount: null, currency: 'NGN' })
  })
  it('other markets use their own saved price, never a conversion', () => {
    assert.deepEqual(priceFor(tee, 'US'), { amount: 119.99, previousAmount: null, currency: 'USD' })
    assert.deepEqual(priceFor(tee, 'GB'), { amount: 95, previousAmount: 120, currency: 'GBP' })
  })
  it('a market with no price, or switched off, is not sold', () => {
    assert.equal(priceFor({ price: 5000 }, 'US'), null)
    assert.equal(priceFor(tee, 'CA'), null)
    assert.equal(isSellable(tee, 'CA'), false)
    assert.equal(isSellable(tee, 'US'), true)
  })
  it('never returns zero or a negative price for a foreign market', () => {
    assert.equal(priceFor({ price: 5000, markets: { US: { price: 0 } } }, 'US'), null)
    assert.equal(priceFor({ price: 5000, markets: { US: { price: -3 } } }, 'US'), null)
    assert.equal(priceFor({ price: 5000, markets: { US: { price: NaN } } }, 'US'), null)
  })
  it('a "was" price is only kept when it is higher than the price', () => {
    assert.equal(priceFor({ price: 100, previousPrice: 80 }, 'NG')?.previousAmount, null)
    assert.equal(priceFor({ price: 100, previousPrice: 150 }, 'NG')?.previousAmount, 150)
    assert.equal(priceFor({ price: 1, markets: { US: { price: 50, previousPrice: 40 } } }, 'US')?.previousAmount, null)
  })
  it('Nigeria can be switched off or overridden per product, and other markets never read the naira price', () => {
    assert.equal(priceFor({ price: 5000, markets: { NG: { price: 5000, available: false } } }, 'NG'), null)
    assert.equal(priceFor({ price: 5000, markets: { NG: { price: 6000 } } }, 'NG')?.amount, 6000)
    assert.equal(priceFor({ price: 5000 }, 'GB'), null)
  })
})

describe('inMarket', () => {
  it('returns the very same object for the plain Nigerian price', () => {
    const p = { price: 45000, previousPrice: 60000, name: 'Cap' }
    assert.equal(inMarket(p, 'NG'), p)
  })
  it('re-prices a copy for another market and leaves the original alone', () => {
    const p = { ...tee, name: 'Tee' }
    const us = inMarket(p, 'US')
    assert.equal(us?.price, 119.99)
    assert.equal(us?.previousPrice, null)
    assert.equal(us?.name, 'Tee')
    assert.equal(p.price, 120000)
  })
  it('is null when not sold there', () => {
    assert.equal(inMarket({ price: 5000 }, 'CA'), null)
  })
})

describe('totals', () => {
  it('adds in cents so floating point never shows through', () => {
    assert.equal(lineTotal(0.1, 3), 0.3)
    assert.equal(sumLines([{ unit: 0.1, qty: 1 }, { unit: 0.2, qty: 1 }]), 0.3)
    assert.equal(lineTotal(119.99, 3), 359.97)
  })
  it('prices a bag in one market and reports what is not sold there', () => {
    const t = cartTotals([{ product: tee, qty: 2 }, { product: { price: 5000 }, qty: 1 }, { product: tee, qty: 1 }], 'US')
    assert.equal(t.currency, 'USD')
    assert.equal(t.subtotal, 359.97)
    assert.deepEqual(t.unavailable, [1])
    assert.deepEqual(t.lines.map(l => l.total), [239.98, 119.99])
  })
  it('a bag in Nigeria is priced in naira', () => {
    const t = cartTotals([{ product: tee, qty: 2 }], 'NG')
    assert.equal(t.subtotal, 240000)
    assert.equal(t.currency, 'NGN')
  })
})

describe('market settings', () => {
  it('only Nigeria is on by default', () => {
    const c = normalizeMarkets(undefined)
    assert.deepEqual(enabledMarkets(c), ['NG'])
    assert.equal(c.defaultMarket, 'NG')
    assert.deepEqual(c, DEFAULT_MARKETS)
  })
  it('an admin can switch markets on, and the currency is always fixed by the market', () => {
    const c = normalizeMarkets({ markets: { US: { enabled: true }, GB: { enabled: true, payment: 'paystack' } }, defaultMarket: 'US' })
    assert.deepEqual(enabledMarkets(c), ['NG', 'US', 'GB'])
    assert.equal(c.defaultMarket, 'US')
    assert.equal(c.markets.US.currency, 'USD')
    assert.equal(c.markets.GB.payment, 'paystack')
  })
  it('Nigeria cannot be turned off or changed to quote-only, and a disabled default falls back to Nigeria', () => {
    const c = normalizeMarkets({ markets: { NG: { enabled: false, delivery: 'quote', payment: 'manual' }, CA: { enabled: false } }, defaultMarket: 'CA' })
    assert.equal(c.markets.NG.enabled, true)
    assert.equal(c.markets.NG.delivery, 'zones')
    assert.equal(c.markets.NG.payment, 'paystack')
    assert.equal(c.defaultMarket, 'NG')
  })
  it('ignores junk values', () => {
    const c = normalizeMarkets({ defaultMarket: 'ZZ', markets: { US: { enabled: 'yes' as never, delivery: 'teleport' as never } } })
    assert.equal(c.markets.US.enabled, false)
    assert.equal(c.markets.US.delivery, 'quote')
    assert.equal(c.defaultMarket, 'NG')
  })
  it('accepts a market from untrusted input only when it is enabled', () => {
    const c = normalizeMarkets({ markets: { US: { enabled: true } } })
    assert.equal(resolveMarket(c, 'US'), 'US')
    assert.equal(resolveMarket(c, 'GB'), null)
    assert.equal(resolveMarket(c, 'us'), null)
    assert.equal(resolveMarket(c, '__proto__'), null)
    assert.equal(resolveMarket(c, undefined), null)
  })
  it('maps countries to markets', () => {
    assert.equal(marketForCountry('NG'), 'NG')
    assert.equal(marketForCountry('gb'), 'GB')
    assert.equal(marketForCountry('UK'), 'GB')
    assert.equal(marketForCountry('FR'), 'FR') // any listed country; whether it is a market depends on the settings
    assert.equal(marketForCountry('Ghana'), 'GH')
    assert.equal(marketForCountry('ZZ'), null)
    assert.equal(marketForCountry(null), null)
  })
})

describe('admin input: market prices', () => {
  it('accepts prices with up to two decimals and drops empty markets', () => {
    const r = pm({ US: { price: '119.99', previousPrice: '', available: true }, CA: { price: '', previousPrice: '' }, GB: { price: '$1,200', previousPrice: '1500.5' } })
    assert.deepEqual(r.errors, {})
    assert.deepEqual(r.value, { US: { price: 119.99 }, GB: { price: 1200, previousPrice: 1500.5 } })
  })
  it('keeps a typed price but switches the market off for the product', () => {
    assert.deepEqual(pm({ US: { price: '50', available: false } }).value, { US: { price: 50, available: false } })
  })
  it('rejects bad amounts with an error under the right field', () => {
    const r = pm({ US: { price: 'abc' }, CA: { price: '0' }, GB: { price: '10', previousPrice: '10' } })
    assert.deepEqual(Object.keys(r.errors).sort(), ['markets.CA.price', 'markets.GB.previousPrice', 'markets.US.price'])
    assert.deepEqual(r.value, {})
  })
  it('a previous price needs a price', () => {
    assert.ok(pm({ US: { price: '', previousPrice: '20' } }).errors['markets.US.price'])
  })
  it('never stores Nigeria, unknown markets or prototype keys', () => {
    const r = pm({ NG: { price: '5' }, FR: { price: '5' }, __proto__: { price: '5' } })
    assert.deepEqual(r.value, {})
    assert.deepEqual(r.errors, {})
  })
  it('rejects an absurd amount', () => {
    assert.ok(pm({ US: { price: '999999999' } }).errors['markets.US.price'])
    assert.ok(pm({ US: { price: '1e9' } }).errors['markets.US.price'])
  })
})

describe('admin input: market settings', () => {
  it('turns markets on and keeps Nigeria out of the form', () => {
    const r = parseMarketsInput({ defaultMarket: 'NG', markets: { US: { enabled: true }, CA: { enabled: false }, GB: { enabled: 'true' } } })
    assert.deepEqual(r.errors, {})
    assert.equal(r.value.markets?.US?.enabled, true)
    assert.equal(r.value.markets?.CA?.enabled, false)
    assert.equal(r.value.markets?.GB?.enabled, false)
    assert.equal(r.value.markets?.NG, undefined)
  })
  it('the default market must be on', () => {
    assert.ok(parseMarketsInput({ defaultMarket: 'US', markets: { US: { enabled: false } } }).errors.defaultMarket)
    assert.ok(parseMarketsInput({ defaultMarket: 'ZZ' }).errors.defaultMarket)
    assert.deepEqual(parseMarketsInput({ defaultMarket: 'US', markets: { US: { enabled: true } } }).errors, {})
  })
  it('round-trips through normalizeMarkets', () => {
    const { value } = parseMarketsInput({ defaultMarket: 'GB', markets: { GB: { enabled: true } } })
    const c = normalizeMarkets(value)
    assert.deepEqual(enabledMarkets(c), ['NG', 'GB'])
    assert.equal(c.defaultMarket, 'GB')
  })
})

describe('added countries', () => {
  const withGhana = normalizeMarkets({ markets: { GH: { enabled: true, currency: 'GHS' }, ZA: { enabled: false, currency: 'USD' } } })
  it('become custom markets with their own currency, quoted by hand', () => {
    assert.equal(withGhana.markets.GH.name, 'Ghana')
    assert.equal(withGhana.markets.GH.currency, 'GHS')
    assert.equal(withGhana.markets.GH.custom, true)
    assert.equal(withGhana.markets.GH.delivery, 'quote')
    assert.equal(withGhana.markets.GH.payment, 'manual')
    assert.equal(withGhana.markets.US.custom, undefined)
    assert.deepEqual(enabledMarkets(withGhana), ['NG', 'GH'])
    assert.deepEqual(pricedMarkets(withGhana).sort(), ['CA', 'GB', 'GH', 'US', 'ZA'])
  })
  it('can use a currency other than the usual one', () => {
    assert.equal(currencyOf(withGhana, 'ZA'), 'USD')
    assert.equal(currencyOf(withGhana, 'FR'), null)
  })
  it('ignore unknown countries, unsupported currencies and prototype keys', () => {
    const c = normalizeMarkets({ markets: { ZZ: { enabled: true, currency: 'USD' }, FR: { enabled: true, currency: 'XXX' }, __proto__: { enabled: true, currency: 'USD' } } as never })
    assert.deepEqual(Object.keys(c.markets).sort(), ['CA', 'GB', 'NG', 'US'])
  })
  it('are priced from the product, in their own currency', () => {
    const p: PricedProduct = { price: 50000, previousPrice: null, markets: { GH: { price: 480 } } }
    assert.deepEqual(priceFor(p, 'GH', withGhana), { amount: 480, previousAmount: null, currency: 'GHS' })
    assert.equal(priceFor(p, 'GH'), null) // not a market in the default settings
    assert.equal(inMarket(p, 'ZA', withGhana), null)
  })
  it('can be added from the list until all are used', () => {
    assert.ok(addableCountries(DEFAULT_MARKETS).some(c => c.code === 'GH'))
    assert.ok(!addableCountries(withGhana).some(c => c.code === 'GH'))
    assert.ok(!addableCountries(DEFAULT_MARKETS).some(c => c.code === 'NG' || c.code === 'US'))
  })
  it('format with the right symbol and decimals', () => {
    assert.equal(formatMoney(480, 'GHS'), 'GH\u20B5480.00')
    assert.equal(formatMoney(12000, 'JPY'), '\u00A512,000')
    assert.equal(formatMoney(12, 'XYZ'), 'XYZ 12.00')
  })
  it('are parsed from the admin form, and only for allowed countries', () => {
    assert.deepEqual(parseMarketPrices({ GH: { price: '480' }, US: { price: '10' } }, ['GH']).value, { GH: { price: 480 } })
    assert.deepEqual(parseMarketPrices({ FR: { price: '10' } }, ['GH']).value, {})
  })
  it('keep their saved prices when the country is removed and the form is saved', () => {
    const existing = { GH: { price: 480 }, US: { price: 100 } }
    assert.deepEqual(mergeMarketPrices(existing, { US: { price: 110 } }, ['US']), { GH: { price: 480 }, US: { price: 110 } })
    assert.deepEqual(mergeMarketPrices(existing, {}, ['GH', 'US']), undefined)
  })
  it('are accepted by the settings form with a currency, and rejected without one', () => {
    const ok = parseMarketsInput({ defaultMarket: 'GH', markets: { GH: { enabled: true, currency: 'GHS' } } })
    assert.deepEqual(ok.errors, {})
    assert.equal(ok.value.markets?.GH?.currency, 'GHS')
    assert.ok(parseMarketsInput({ markets: { GH: { enabled: true } } }).errors['markets.GH.currency'])
    assert.ok(parseMarketsInput({ markets: { GH: { enabled: true, currency: 'XXX' } } }).errors['markets.GH.currency'])
    assert.ok(parseMarketsInput({ markets: { ZZ: { enabled: true, currency: 'USD' } } }).errors['markets.ZZ'])
  })
  it('find a country by name or alias', () => {
    assert.equal(countryCode('united kingdom'), 'GB')
    assert.equal(countryCode('USA'), 'US')
    assert.equal(countryCode('nowhere'), null)
  })
})
