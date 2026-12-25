'use client'

// Markets: which countries the store sells to, and the price of every piece in each country's currency.
// Prices are entered by hand and never converted from naira. A piece with no price in a country is not sold there.
// Admins can add any country from the list (with the currency it is priced in) and remove the ones they added.
import { useMemo, useState } from 'react'
import { SUPPORTED_CURRENCIES, addableCountries, countryByCode, currencySymbol, enabledMarkets, type MarketCode, type MarketsConfig } from '@/lib/pricing'
import { pricedMarkets } from '@/lib/pricing/parse'
import type { Product } from '@/lib/types'
import { SubmitButton } from '@/components/spinner'
import { money } from '../../_lib/shared'
import { saveMarketPricesAction, saveMarketSettingsAction } from './actions'
import { btnPrimary, Confirm, DataTable, Field, fieldClass, IconTile, Notice, nm, PageHead, Select, SectionCard, SectionHeading, StateChip, SummaryStrip, Switch, Thumb, useAction } from './ui'

const label = (config: MarketsConfig, code: MarketCode) => `${config.markets[code].name} (${config.markets[code].currency})`

export default function Markets({ markets, products }: { markets: MarketsConfig; products: Product[] }) {
  const { run, pending } = useAction()
  const codes = pricedMarkets(markets)

  // ---- countries ----
  // `toggles` and `dfltEdit` hold unsaved changes on top of what is saved, so they survive the refresh that follows an add or remove.
  const [toggles, setToggles] = useState<Record<string, boolean>>({})
  const [dfltEdit, setDfltEdit] = useState<MarketCode | null>(null)
  const [settingsError, setSettingsError] = useState('')
  const isOn = (c: MarketCode) => toggles[c] ?? markets.markets[c].enabled
  const dflt = dfltEdit ?? markets.defaultMarket
  const enabledNow: MarketCode[] = ['NG', ...codes.filter(isOn)]
  const defaultOk = enabledNow.includes(dflt)
  const settingsDirty = codes.some(c => isOn(c) !== markets.markets[c].enabled) || dflt !== markets.defaultMarket

  /** The full desired state of the countries: every country in `list`, with its switch and (for added ones) its currency. */
  const stateFor = (list: MarketCode[], def: MarketCode) => ({
    defaultMarket: list.includes(def) && (def === 'NG' || isOn(def)) ? def : 'NG',
    markets: Object.fromEntries(list.map(c => [c, markets.markets[c].custom ? { enabled: isOn(c), currency: markets.markets[c].currency } : { enabled: isOn(c) }])),
  })

  async function saveSettings() {
    setSettingsError('')
    const r = await run(() => saveMarketSettingsAction(stateFor(codes, defaultOk ? dflt : 'NG')), 'Countries saved')
    if (r && r.ok) { setToggles({}); setDfltEdit(null) }
    if (r && !r.ok) setSettingsError(r.fieldErrors?.defaultMarket ?? r.error ?? '')
  }

  // ---- add and remove a country ----
  const addable = useMemo(() => addableCountries(markets), [markets])
  const customCount = codes.filter(c => markets.markets[c].custom).length
  const [addCode, setAddCode] = useState('')
  const [addCurrency, setAddCurrency] = useState('')
  const [addError, setAddError] = useState('')
  const [removing, setRemoving] = useState<MarketCode | null>(null)
  const chosen = countryByCode(addCode)
  const currency = addCurrency || chosen?.currency || ''
  const currencies = useMemo(() => {
    // The country's usual currency first, then the ones shoppers abroad commonly pay in, then the rest.
    const first = [chosen?.currency, 'USD', 'EUR', 'GBP', 'CAD'].filter((c, i, a): c is string => !!c && SUPPORTED_CURRENCIES.includes(c) && a.indexOf(c) === i)
    return [...first, ...SUPPORTED_CURRENCIES.filter(c => !first.includes(c)).sort()]
  }, [chosen])

  async function addCountry() {
    setAddError('')
    if (!chosen) { setAddError('Choose a country to add.'); return }
    const body = stateFor(codes, dflt)
    const rows = { ...body.markets, [chosen.code]: { enabled: true, currency } }
    const r = await run(() => saveMarketSettingsAction({ defaultMarket: body.defaultMarket, markets: rows }), `${chosen.name} added. Set its prices below.`)
    if (r && r.ok) { setAddCode(''); setAddCurrency('') }
    if (r && !r.ok) setAddError(r.fieldErrors?.[`markets.${chosen.code}.currency`] ?? r.fieldErrors?.[`markets.${chosen.code}`] ?? r.fieldErrors?.markets ?? r.error ?? '')
  }

  async function removeCountry() {
    const code = removing
    if (!code) return
    const rest = codes.filter(c => c !== code)
    const body = stateFor(rest, dflt)
    const r = await run(() => saveMarketSettingsAction(body), `${markets.markets[code].name} removed`)
    if (r && r.ok) { setRemoving(null); setToggles(t => { const { [code]: _gone, ...keep } = t; return keep }); if (dfltEdit === code) setDfltEdit(null) }
    else if (r) setSettingsError(r.error ?? '')
  }

  // ---- prices ----
  // Edits are kept per product and country on top of the saved prices, so adding a country never loses what is being typed.
  const sorted = useMemo(() => [...products].sort((a, b) => Number(b.availability === 'available') - Number(a.availability === 'available') || a.name.localeCompare(b.name)), [products])
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const savedPrice = (p: Product, code: MarketCode) => (p.markets?.[code] ? String(p.markets[code]!.price) : '')
  const priceOf = (p: Product, code: MarketCode) => edits[p.slug]?.[code] ?? savedPrice(p, code)
  const availableIn = (p: Product, code: MarketCode) => p.markets?.[code]?.available !== false
  const changed = sorted.filter(p => codes.some(c => priceOf(p, c).trim() !== savedPrice(p, c).trim()))
  const set = (slug: string, code: MarketCode, price: string) => setEdits(e => ({ ...e, [slug]: { ...e[slug], [code]: price } }))
  const priced = (code: MarketCode) => sorted.filter(p => p.availability === 'available' && priceOf(p, code).trim() !== '' && availableIn(p, code)).length
  const forSale = sorted.filter(p => p.availability === 'available').length

  async function savePrices() {
    setErrors({})
    const rows = changed.map(p => ({
      slug: p.slug,
      markets: Object.fromEntries(codes.map(c => [c, { price: priceOf(p, c), previousPrice: p.markets?.[c]?.previousPrice ? String(p.markets[c]!.previousPrice) : '', available: availableIn(p, c) }])),
    }))
    const r = await run(() => saveMarketPricesAction({ rows }), x => (x.saved === 1 ? 'Prices saved for 1 product' : `Prices saved for ${x.saved} products`))
    if (r && r.ok) setEdits({})
    if (r && !r.ok) setErrors(r.fieldErrors ?? {})
  }

  const priceInput = (p: Product, code: MarketCode) => {
    const key = `${p.slug}.${code}.price`
    const sym = currencySymbol(markets.markets[code].currency)
    return <span className="grid min-w-32 gap-1"><span className="relative block">
      <span aria-hidden="true" className="absolute top-1/2 left-3 -translate-y-1/2 text-muted">{sym}</span>
      <input inputMode="decimal" aria-label={`${p.name}${p.reference ? ` ${p.reference}` : ''} price in ${markets.markets[code].name}`} placeholder="Not sold" className={fieldClass} style={{ paddingLeft: sym.length > 1 ? `${0.9 + sym.length * 0.65}rem` : '1.75rem' }}
        value={priceOf(p, code)} aria-invalid={errors[key] ? true : undefined} onChange={e => set(p.slug, code, e.target.value)} />
    </span>
      {!availableIn(p, code) && priceOf(p, code).trim() && <span className="text-xs text-muted" style={nm}>Switched off for this piece (edit the product to change it)</span>}
      {errors[key] && <span role="alert" className="text-xs text-[#d1242a]" style={nm}>{errors[key]}</span>}</span>
  }

  return <>
    <PageHead title="Markets" sub="Choose the countries you sell to and set each price in that country’s currency." />

    <SummaryStrip items={[
      { label: 'Countries on', value: `${enabledMarkets(markets).length} of ${codes.length + 1}`, tone: enabledMarkets(markets).length > 1 ? 'on' : 'off' },
      { label: 'Shown first', value: markets.markets[markets.defaultMarket].name },
      { label: 'Added by you', value: String(customCount) },
      { label: 'Pieces on sale', value: String(forSale) },
    ]} />

    <SectionCard icon="globe" title="Countries" status={<StateChip tone={enabledMarkets(markets).length > 1 ? 'on' : 'off'}>{enabledMarkets(markets).length > 1 ? `${enabledMarkets(markets).length} on` : 'Nigeria only'}</StateChip>} desc="Shoppers can switch between the countries that are on. A country that is off cannot be chosen and shows no prices.">
      <ul className="divide-y divide-line rounded-2xl border border-line">
        <li className="flex items-center justify-between gap-4 px-4 py-3"><div><p className="text-sm font-semibold">Nigeria <span className="font-normal text-muted">(NGN)</span></p><p className="text-sm text-muted" style={nm}>Always on. Delivery by zone, paid online with Paystack.</p></div><span className="text-xs text-muted" style={nm}>Always on</span></li>
        {codes.map(code => <li key={code} className="flex items-center justify-between gap-4 px-4 py-3">
          <div className="min-w-0"><p className="text-sm font-semibold">{markets.markets[code].name} <span className="font-normal text-muted">({markets.markets[code].currency})</span></p><p className="text-sm text-muted" style={nm}>{priced(code)} of {forSale} pieces on sale have a price here.</p></div>
          <div className="flex shrink-0 items-center gap-3">
            {markets.markets[code].custom && <button type="button" onClick={() => setRemoving(code)} disabled={pending} aria-label={`Remove ${markets.markets[code].name}`} className="min-h-11 px-2 text-sm text-muted underline underline-offset-4 hover:text-ink">Remove</button>}
            <Switch on={isOn(code)} onChange={v => setToggles(t => ({ ...t, [code]: v }))} label={`Sell in ${markets.markets[code].name}`} />
          </div>
        </li>)}
      </ul>
      {codes.some(isOn) && <div className="mt-4"><Notice>Online checkout for these countries is not open yet. Shoppers see the prices and a note that orders to their country open soon, and they can write to you to order meanwhile.</Notice></div>}
      <div className="mt-5 grid max-w-sm gap-4">
        <Field label="Market shown first" hint="What shoppers see before they choose, when we cannot tell where they are.">
          <Select label="Market shown first" value={defaultOk ? dflt : 'NG'} onChange={v => setDfltEdit(v)} options={enabledNow.map(c => ({ v: c, n: label(markets, c) }))} />
        </Field>
        {settingsError && <Notice tone="error">{settingsError}</Notice>}
        <div><SubmitButton type="button" className={btnPrimary} pending={pending} pendingLabel="Saving…" disabled={!settingsDirty} onClick={saveSettings}>Save countries</SubmitButton></div>
      </div>

      <div className="rounded-2xl bg-brand-soft/60 p-5">
        <div className="flex items-start gap-3"><IconTile name="plus" /><div><h3 className="text-base font-semibold">Add a country</h3>
        <p className="mt-1 max-w-2xl text-sm text-muted" style={nm}>Pick a country and the currency you will price it in. It then appears in the price list below, on each product and in the shoppers’ country chooser. Orders to added countries are quoted by hand.</p></div></div>
        {customCount >= 30 ? <div className="mt-4"><Notice>You have added the most countries allowed (30). Remove one to add another.</Notice></div> : addable.length === 0 ? <div className="mt-4"><Notice>Every country in the list has been added.</Notice></div> : (
          <div className="mt-4 grid max-w-xl gap-4 sm:grid-cols-2">
            <Field label="Country">
              <Select label="Country to add" value={addCode} onChange={v => { setAddCode(v); setAddCurrency('') }} placeholder="Choose a country…" options={addable.map(c => ({ v: c.code, n: c.name }))} />
            </Field>
            <Field label="Currency" hint={chosen ? `${chosen.name} normally uses ${chosen.currency}.` : undefined}>
              <Select label="Currency" value={currency} onChange={v => setAddCurrency(v)} placeholder="Choose a currency…" disabled={!chosen} options={currencies.map(c => ({ v: c, n: `${c} (${currencySymbol(c)})` }))} />
            </Field>
            {addError && <div className="sm:col-span-2"><Notice tone="error">{addError}</Notice></div>}
            <div className="sm:col-span-2"><SubmitButton type="button" className={btnPrimary} pending={pending} pendingLabel="Adding…" disabled={!chosen || !currency} onClick={addCountry}>{chosen ? `Add ${chosen.name}` : 'Add country'}</SubmitButton></div>
          </div>
        )}
      </div>
    </SectionCard>

    <section className="mt-8">
      <SectionHeading icon="grid" title="Prices by country" status={changed.length > 0 ? <StateChip tone="warn">{changed.length} unsaved</StateChip> : undefined} desc="Type the price shoppers pay in each currency, for example 119.99. Leave a box empty to not sell that piece there. The naira price is edited on the product itself. Edit a product to set a “was” price for a country.">
        <SubmitButton type="button" className={btnPrimary} pending={pending} pendingLabel="Saving…" disabled={changed.length === 0} onClick={savePrices}>{changed.length ? `Save prices (${changed.length})` : 'Save prices'}</SubmitButton>
      </SectionHeading>
      <div className="mt-5">
        {codes.length === 0 ? <Notice>Only Nigeria is set up. Add a country above to price your pieces in another currency.</Notice> : (
          <DataTable head={['Product', 'Naira', ...codes.map(c => label(markets, c))]} minWidth={Math.max(760, 300 + codes.length * 170)}
            rows={sorted.map(p => ({
              key: p.slug,
              mobile: <div className="grid gap-3 py-3 pr-4 pl-4">
                <div className="flex items-center gap-3"><Thumb src={p.photos[0]?.url} /><div className="min-w-0"><p className="truncate text-sm font-semibold" style={nm}>{p.name}{p.reference && <span className="font-normal text-muted"> · {p.reference}</span>}</p><p className="text-sm text-muted" style={nm}>{money(p.price)}{p.availability === 'archive' ? ' · Archive' : ''}</p></div></div>
                {codes.map(code => <div key={code} className="grid gap-1"><span className="text-xs font-semibold text-muted" style={nm}>{label(markets, code)}{markets.markets[code].enabled ? '' : ' · off'}</span>{priceInput(p, code)}</div>)}
              </div>,
              cells: [
                <div key="n" className="flex items-center gap-3"><Thumb src={p.photos[0]?.url} /><div className="min-w-0"><p className="truncate font-semibold" style={nm}>{p.name}</p><p className="truncate text-muted" style={nm}>{p.reference ?? p.categories.join(', ')}{p.availability === 'archive' ? ' · Archive' : ''}</p></div></div>,
                <span key="ng" className="whitespace-nowrap">{money(p.price)}</span>,
                ...codes.map(code => <span key={code}>{priceInput(p, code)}</span>),
              ],
            }))} />
        )}
      </div>
      {enabledMarkets(markets).length === 1 && codes.length > 0 && <p className="mt-3 text-sm text-muted" style={nm}>Only Nigeria is on at the moment. You can enter prices ahead of time; they show once you switch a country on above.</p>}
    </section>

    {removing && <Confirm title={`Remove ${markets.markets[removing].name}?`} confirmLabel="Remove country" danger busy={pending}
      body={<>Shoppers will no longer be able to choose {markets.markets[removing].name}, and its prices stop showing. The prices you entered are kept, so adding {markets.markets[removing].name} back brings them back.</>}
      onConfirm={removeCountry} onCancel={() => setRemoving(null)} />}
  </>
}
