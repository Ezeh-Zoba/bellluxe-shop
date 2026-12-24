'use client'

// Markets: which countries the store sells to, and the price of every piece in each country's currency.
// Prices are entered by hand and never converted from naira. A piece with no price in a country is not sold there.
import { useMemo, useState } from 'react'
import { CURRENCY_OF, currencySymbol, enabledMarkets, type MarketCode, type MarketsConfig } from '@/lib/pricing'
import { PRICED_MARKETS, type PricedMarket } from '@/lib/pricing/parse'
import type { Product } from '@/lib/types'
import { SubmitButton } from '@/components/spinner'
import { money } from '../../_lib/shared'
import { saveMarketPricesAction, saveMarketSettingsAction } from './actions'
import { btnPrimary, DataTable, Field, fieldClass, Notice, nm, PageHead, Select, Switch, Thumb, useAction } from './ui'

type Cell = { price: string; previousPrice: string; available: boolean }
type Grid = Record<string, Record<PricedMarket, Cell>>

const cellsOf = (p: Product): Record<PricedMarket, Cell> => Object.fromEntries(PRICED_MARKETS.map(code => {
  const m = p.markets?.[code]
  return [code, { price: m ? String(m.price) : '', previousPrice: m?.previousPrice ? String(m.previousPrice) : '', available: m?.available !== false }]
})) as Record<PricedMarket, Cell>

export default function Markets({ markets, products }: { markets: MarketsConfig; products: Product[] }) {
  const { run, pending } = useAction()

  // ---- countries ----
  const [on, setOn] = useState<Record<PricedMarket, boolean>>(() => Object.fromEntries(PRICED_MARKETS.map(c => [c, markets.markets[c].enabled])) as Record<PricedMarket, boolean>)
  const [dflt, setDflt] = useState<MarketCode>(markets.defaultMarket)
  const [settingsError, setSettingsError] = useState('')
  const enabledNow = ['NG' as MarketCode, ...PRICED_MARKETS.filter(c => on[c])]
  const defaultOk = enabledNow.includes(dflt)
  const settingsDirty = PRICED_MARKETS.some(c => on[c] !== markets.markets[c].enabled) || dflt !== markets.defaultMarket

  async function saveSettings() {
    setSettingsError('')
    const effective = defaultOk ? dflt : 'NG'
    const r = await run(() => saveMarketSettingsAction({ defaultMarket: effective, markets: Object.fromEntries(PRICED_MARKETS.map(c => [c, { enabled: on[c] }])) }), 'Countries saved')
    if (r && !r.ok) setSettingsError(r.fieldErrors?.defaultMarket ?? r.error ?? '')
  }

  // ---- prices ----
  const sorted = useMemo(() => [...products].sort((a, b) => Number(b.availability === 'available') - Number(a.availability === 'available') || a.name.localeCompare(b.name)), [products])
  const saved = useMemo<Grid>(() => Object.fromEntries(sorted.map(p => [p.slug, cellsOf(p)])), [sorted])
  const [grid, setGrid] = useState<Grid>(saved)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const changed = sorted.filter(p => PRICED_MARKETS.some(c => grid[p.slug]?.[c].price.trim() !== saved[p.slug][c].price.trim()))
  const set = (slug: string, code: PricedMarket, price: string) => setGrid(g => ({ ...g, [slug]: { ...g[slug], [code]: { ...g[slug][code], price } } }))
  const priced = (code: PricedMarket) => sorted.filter(p => p.availability === 'available' && grid[p.slug][code].price.trim() !== '' && grid[p.slug][code].available).length
  const forSale = sorted.filter(p => p.availability === 'available').length

  async function savePrices() {
    setErrors({})
    const rows = changed.map(p => ({ slug: p.slug, markets: Object.fromEntries(PRICED_MARKETS.map(c => [c, grid[p.slug][c]])) }))
    const r = await run(() => saveMarketPricesAction({ rows }), x => (x.saved === 1 ? 'Prices saved for 1 product' : `Prices saved for ${x.saved} products`))
    if (r && !r.ok) setErrors(r.fieldErrors ?? {})
  }

  const priceInput = (p: Product, code: PricedMarket) => {
    const key = `${p.slug}.${code}.price`
    const sym = currencySymbol(CURRENCY_OF[code])
    const cell = grid[p.slug][code]
    return <span className="grid min-w-32 gap-1"><span className="relative block">
      <span aria-hidden="true" className="absolute top-1/2 left-3 -translate-y-1/2 text-muted">{sym}</span>
      <input inputMode="decimal" aria-label={`${p.name}${p.reference ? ` ${p.reference}` : ''} price in ${markets.markets[code].name}`} placeholder="Not sold" className={fieldClass} style={{ paddingLeft: sym.length > 1 ? '2.6rem' : '1.75rem' }}
        value={cell.price} aria-invalid={errors[key] ? true : undefined} onChange={e => set(p.slug, code, e.target.value)} />
    </span>
      {!cell.available && cell.price.trim() && <span className="text-xs text-muted" style={nm}>Switched off for this piece (edit the product to change it)</span>}
      {errors[key] && <span role="alert" className="text-xs text-[#d1242a]" style={nm}>{errors[key]}</span>}</span>
  }

  return <>
    <PageHead title="Markets" sub="Choose the countries you sell to and set each price in that country’s currency." />

    <section className="rounded-3xl border border-line bg-paper p-5 sm:p-7">
      <h2 className="font-editorial text-2xl">Countries</h2>
      <p className="mt-1 text-sm text-muted" style={nm}>Shoppers can switch between the countries that are on. A country that is off cannot be chosen and shows no prices.</p>
      <ul className="mt-5 divide-y divide-line rounded-2xl border border-line">
        <li className="flex items-center justify-between gap-4 px-4 py-3"><div><p className="text-sm font-semibold">Nigeria <span className="font-normal text-muted">(NGN)</span></p><p className="text-sm text-muted" style={nm}>Always on. Delivery by zone, paid online with Paystack.</p></div><span className="text-xs text-muted" style={nm}>Always on</span></li>
        {PRICED_MARKETS.map(code => <li key={code} className="flex items-center justify-between gap-4 px-4 py-3">
          <div><p className="text-sm font-semibold">{markets.markets[code].name} <span className="font-normal text-muted">({markets.markets[code].currency})</span></p><p className="text-sm text-muted" style={nm}>{priced(code)} of {forSale} pieces on sale have a price here.</p></div>
          <Switch on={on[code]} onChange={v => setOn(o => ({ ...o, [code]: v }))} label={`Sell in ${markets.markets[code].name}`} />
        </li>)}
      </ul>
      {PRICED_MARKETS.some(c => on[c]) && <div className="mt-4"><Notice>Online checkout for these countries is not open yet. Shoppers see the prices and a note that orders to their country open soon, and they can write to you to order meanwhile.</Notice></div>}
      <div className="mt-5 grid max-w-sm gap-4">
        <Field label="Market shown first" hint="What shoppers see before they choose, when we cannot tell where they are.">
          <Select label="Market shown first" value={defaultOk ? dflt : 'NG'} onChange={v => setDflt(v)} options={enabledNow.map(c => ({ v: c, n: `${markets.markets[c].name} (${markets.markets[c].currency})` }))} />
        </Field>
        {settingsError && <Notice tone="error">{settingsError}</Notice>}
        <div><SubmitButton type="button" className={btnPrimary} pending={pending} pendingLabel="Saving…" disabled={!settingsDirty} onClick={saveSettings}>Save countries</SubmitButton></div>
      </div>
    </section>

    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="font-editorial text-2xl">Prices by country</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted" style={nm}>Type the price shoppers pay in each currency, for example 119.99. Leave a box empty to not sell that piece there. The naira price is edited on the product itself. Edit a product to set a “was” price for a country.</p></div>
        <SubmitButton type="button" className={btnPrimary} pending={pending} pendingLabel="Saving…" disabled={changed.length === 0} onClick={savePrices}>{changed.length ? `Save prices (${changed.length})` : 'Save prices'}</SubmitButton>
      </div>
      <div className="mt-5">
        <DataTable head={['Product', 'Naira', ...PRICED_MARKETS.map(c => `${markets.markets[c].name} (${markets.markets[c].currency})`)]} minWidth={760}
          rows={sorted.map(p => ({
            key: p.slug,
            mobile: <div className="grid gap-3 py-3 pr-4 pl-4">
              <div className="flex items-center gap-3"><Thumb src={p.photos[0]?.url} /><div className="min-w-0"><p className="truncate text-sm font-semibold" style={nm}>{p.name}{p.reference && <span className="font-normal text-muted"> · {p.reference}</span>}</p><p className="text-sm text-muted" style={nm}>{money(p.price)}{p.availability === 'archive' ? ' · Archive' : ''}</p></div></div>
              {PRICED_MARKETS.map(code => <div key={code} className="grid gap-1"><span className="text-xs font-semibold text-muted" style={nm}>{markets.markets[code].name} ({markets.markets[code].currency}){markets.markets[code].enabled ? '' : ' · off'}</span>{priceInput(p, code)}</div>)}
            </div>,
            cells: [
              <div key="n" className="flex items-center gap-3"><Thumb src={p.photos[0]?.url} /><div className="min-w-0"><p className="truncate font-semibold" style={nm}>{p.name}</p><p className="truncate text-muted" style={nm}>{p.reference ?? p.categories.join(', ')}{p.availability === 'archive' ? ' · Archive' : ''}</p></div></div>,
              <span key="ng" className="whitespace-nowrap">{money(p.price)}</span>,
              ...PRICED_MARKETS.map(code => <span key={code}>{priceInput(p, code)}</span>),
            ],
          }))} />
      </div>
      {enabledMarkets(markets).length === 1 && <p className="mt-3 text-sm text-muted" style={nm}>Only Nigeria is on at the moment. You can enter prices ahead of time; they show once you switch a country on above.</p>}
    </section>
  </>
}
