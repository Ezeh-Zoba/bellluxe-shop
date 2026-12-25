'use client'

// Which market the shopper is browsing in (Nigeria, plus any country an admin added), and the helpers that follow from it.
//
// The catalogue pages are static, so the server always renders the store's default market. This provider
// then works out the shopper's own market in the browser, in this order:
//   1. a market they picked (the `bl_market` cookie, which is also how a choice is remembered)
//   2. the market saved on their account (signed in, no pick on this browser yet)
//   3. a suggestion from their IP country (the `bl_geo` cookie, set by src/proxy.ts)
//   4. the store's default market (Nigeria unless an admin changed it)
// A market only counts when an admin has enabled it. Prices are re-read from the product's `markets` map and
// never converted. All of this is display: the server prices every order again from the database.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToast } from '@/components/toast'
import { useSession } from '@/components/use-session'
import {
  DEFAULT_MARKETS, GEO_COOKIE, MARKET_COOKIE, currencyOf, enabledMarkets, formatMoney, inMarket, resolveMarket,
  type CurrencyCode, type MarketCode, type MarketsConfig, type PricedProduct,
} from '@/lib/pricing'

export type MarketApi = {
  market: MarketCode
  currency: CurrencyCode
  /** Country name of the current market, e.g. "United Kingdom". */
  name: string
  config: MarketsConfig
  /** The markets a shopper can pick from. One entry means there is nothing to choose and no selector is shown. */
  enabled: MarketCode[]
  /** false until the browser has worked out the shopper's market. Prices on the page may still change until then. */
  ready: boolean
  /** Pick a market. Remembered in a cookie, and saved on the account when signed in. */
  setMarket: (code: MarketCode) => void
  /** The market chooser (src/components/market-picker.tsx) is open. */
  pickerOpen: boolean
  openPicker: () => void
  closePicker: () => void
  /** An amount of this market's currency, e.g. "$119.99". */
  fmt: (amount: number) => string
  /** Online orders are paused (Admin > Settings): prices read "Price soon" and nothing can be bought. */
  paused: boolean
  /** The product as shoppers in this market see it (`price` is that market's price), or null when not sold here. */
  project: <T extends PricedProduct>(product: T) => T | null
}

/** The currency a market is priced in. A market missing from the config cannot be chosen, so NGN is only a safe default. */
const cur = (config: MarketsConfig, market: MarketCode) => currencyOf(config, market) ?? 'NGN'

export const PRICE_SOON = 'Price soon'

const fallback = (config: MarketsConfig): MarketApi => ({
  market: config.defaultMarket,
  currency: cur(config, config.defaultMarket),
  name: config.markets[config.defaultMarket].name,
  config,
  enabled: enabledMarkets(config),
  ready: false,
  paused: false,
  setMarket: () => {},
  pickerOpen: false,
  openPicker: () => {},
  closePicker: () => {},
  fmt: n => formatMoney(n, cur(config, config.defaultMarket)),
  project: p => inMarket(p, config.defaultMarket, config),
})

const MarketContext = createContext<MarketApi | null>(null)

/** Without a provider (a page outside the storefront shell) everything behaves as the default Nigerian store. */
export function useMarket(): MarketApi {
  return useContext(MarketContext) ?? fallback(DEFAULT_MARKETS)
}

const readCookie = (name: string): string | null => {
  const hit = document.cookie.split('; ').find(c => c.startsWith(`${name}=`))
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null
}
const writeCookie = (name: string, value: string) => {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`
}

type Source = 'default' | 'geo' | 'account' | 'chosen'
const NOTED_KEY = 'belluxe-market-noted'

export function MarketProvider({ config, paused = false, children }: { config: MarketsConfig; paused?: boolean; children: ReactNode }) {
  const toast = useToast()
  const session = useSession()
  const [market, setMarketState] = useState<MarketCode>(config.defaultMarket)
  const [ready, setReady] = useState(false)
  const [picker, setPicker] = useState(false)
  const source = useRef<Source>('default')
  const current = useRef<MarketCode>(market) // the latest market, readable inside callbacks without re-creating them
  useEffect(() => { current.current = market }, [market])
  const enabled = useMemo(() => enabledMarkets(config), [config])

  // 1, 3 and 4: this browser's own pick, else the IP suggestion, else the store default.
  useEffect(() => {
    const chosen = resolveMarket(config, readCookie(MARKET_COOKIE))
    const geo = resolveMarket(config, readCookie(GEO_COOKIE))
    const next = chosen ?? geo ?? config.defaultMarket
    source.current = chosen ? 'chosen' : geo ? 'geo' : 'default'
    setMarketState(next)
    setReady(true)
    // A suggestion, not a choice: say so once, with a way to change it.
    if (!chosen && geo && geo !== config.defaultMarket) {
      try {
        if (!localStorage.getItem(NOTED_KEY)) {
          localStorage.setItem(NOTED_KEY, '1')
          toast.info(`Showing prices in ${currencyOf(config, geo)} for ${config.markets[geo].name}.`, { action: { label: 'Change', onClick: () => setPicker(true) }, duration: 9000 })
        }
      } catch { /* storage blocked: the note simply shows again next visit */ }
    }
  }, [config]) // eslint-disable-line react-hooks/exhaustive-deps

  // 2: a signed-in customer's saved market, unless this browser already has a pick of its own.
  useEffect(() => {
    if (!ready || !session?.signedIn || source.current === 'chosen') return
    const saved = resolveMarket(config, session.market)
    if (!saved) return
    source.current = 'account'
    setMarketState(saved)
  }, [ready, session, config])

  // Mirror the market onto <html> so CSS can hide prices until the right currency is in place (see styles.css).
  useEffect(() => {
    if (!ready) return
    const root = document.documentElement
    root.dataset.market = market
    root.dataset.marketReady = '1'
  }, [market, ready])

  const setMarket = useCallback((code: MarketCode) => {
    const next = resolveMarket(config, code)
    if (!next) return
    source.current = 'chosen'
    if (current.current !== next) {
      current.current = next
      setMarketState(next)
      toast.info(`Prices now in ${currencyOf(config, next)} for ${config.markets[next].name}.`)
    }
    writeCookie(MARKET_COOKIE, next)
    // Signed in: remember it on the account too. Fire and forget; the cookie already holds the choice.
    if (session?.signedIn) {
      fetch('/api/market', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ market: next }) }).catch(() => {})
    }
  }, [config, session, toast])

  const api = useMemo<MarketApi>(() => {
    const currency = cur(config, market)
    return {
      market, currency, name: config.markets[market].name, config, enabled, ready, paused, setMarket,
      pickerOpen: picker && enabled.length > 1,
      openPicker: () => setPicker(true),
      closePicker: () => setPicker(false),
      fmt: n => (paused ? PRICE_SOON : formatMoney(n, currency)),
      // While paused there is no "was" price either: a struck-through "Price soon" would read oddly.
      project: p => { const r = inMarket(p, market, config); return r && paused ? { ...r, previousPrice: null } : r },
    }
  }, [market, config, enabled, ready, paused, setMarket, picker])

  return <MarketContext.Provider value={api}>{children}</MarketContext.Provider>
}
