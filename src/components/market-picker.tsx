'use client'

// The market selector: a small flag button (header, menu, footer) and the sheet it opens.
// Flags are inline SVG because Windows does not draw emoji flags.
import { useEffect, useRef } from 'react'
import { useMarket } from '@/components/market-context'
import { BUILT_IN_MARKETS, currencyOf, type MarketCode } from '@/lib/pricing'

export function Flag({ code, className = 'h-4 w-6' }: { code: MarketCode; className?: string }) {
  // Only the built-in countries have a drawn flag. An added country gets a neutral tile with its two-letter code.
  if (!BUILT_IN_MARKETS.includes(code)) {
    return (
      <svg viewBox="0 0 30 20" className={`${className} shrink-0 rounded-[3px] ring-1 ring-black/15`} aria-hidden="true" focusable="false">
        <rect width="30" height="20" fill="#334678" />
        <text x="15" y="14" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="system-ui, sans-serif" fill="#fff">{code}</text>
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 30 20" className={`${className} shrink-0 rounded-[3px] ring-1 ring-black/15`} aria-hidden="true" focusable="false">
      {code === 'NG' && <><rect width="30" height="20" fill="#008751" /><rect x="10" width="10" height="20" fill="#fff" /></>}
      {code === 'US' && <>
        <rect width="30" height="20" fill="#fff" />
        {[0, 2, 4, 6].map(i => <rect key={i} y={(i * 20) / 7} width="30" height={20 / 7} fill="#b22234" />)}
        <rect width="13" height={(20 * 4) / 7} fill="#3c3b6e" />
        {[2.6, 6.5, 10.4].flatMap(x => [2.4, 5.6, 8.8].map(y => <circle key={`${x}-${y}`} cx={x} cy={y} r=".8" fill="#fff" />))}
      </>}
      {code === 'CA' && <>
        <rect width="30" height="20" fill="#fff" />
        <rect width="7.5" height="20" fill="#d52b1e" /><rect x="22.5" width="7.5" height="20" fill="#d52b1e" />
        <path fill="#d52b1e" d="M15 3.6l1.5 2.9 1.9-.7-.7 3.6 1.9-1 .5 1.5-2.3 2 .4 1-3.4-.7v3.3h-1.6v-3.3l-3.4.7.4-1-2.3-2 .5-1.5 1.9 1-.7-3.6 1.9.7z" />
      </>}
      {code === 'GB' && <>
        <rect width="30" height="20" fill="#012169" />
        <path d="M0 0l30 20M30 0L0 20" stroke="#fff" strokeWidth="4" />
        <path d="M0 0l30 20M30 0L0 20" stroke="#c8102e" strokeWidth="1.4" />
        <path d="M15 0v20M0 10h30" stroke="#fff" strokeWidth="6.4" />
        <path d="M15 0v20M0 10h30" stroke="#c8102e" strokeWidth="3.6" />
      </>}
    </svg>
  )
}

/** Header and footer button: flag and currency code. Renders nothing while there is only one market to choose. */
export function MarketButton({ className = '', label = false }: { className?: string; label?: boolean }) {
  const { market, currency, name, enabled, openPicker } = useMarket()
  if (enabled.length < 2) return null
  return (
    <button type="button" onClick={openPicker} aria-haspopup="dialog" aria-label={`Country and currency: ${name}, ${currency}. Change`} className={`inline-flex min-h-11 items-center gap-2 text-sm font-medium ${className}`}>
      <Flag code={market} />
      <span>{label ? `${name} · ${currency}` : currency}</span>
      <svg viewBox="0 0 12 12" className="size-3 opacity-60" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  )
}

/** One row for the mobile menu: what the shopper is shopping in, tap to change. */
export function MarketRow() {
  const { market, currency, name, enabled, openPicker } = useMarket()
  if (enabled.length < 2) return null
  return (
    <button type="button" onClick={openPicker} aria-haspopup="dialog" className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-line px-4 text-left text-sm">
      <Flag code={market} className="h-5 w-7" />
      <span className="min-w-0 flex-1"><span className="block font-semibold">{name}</span><span className="block text-xs text-muted">Prices in {currency}</span></span>
      <span className="text-xs font-semibold underline underline-offset-4">Change</span>
    </button>
  )
}

/** The sheet itself. Mounted once, near the top of the storefront; it shows only while `pickerOpen`. */
export function MarketPicker() {
  const { pickerOpen, closePicker, market, enabled, config, setMarket } = useMarket()
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!pickerOpen) return
    const opener = document.activeElement as HTMLElement | null
    const options = () => Array.from(panel.current?.querySelectorAll<HTMLElement>('button') ?? [])
    ;(options().find(b => b.getAttribute('aria-checked') === 'true') ?? options()[0])?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closePicker(); return }
      if (e.key !== 'Tab') return
      const els = options()
      if (!els.length) return
      const first = els[0], last = els[els.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; opener?.focus?.() }
  }, [pickerOpen, closePicker])

  if (!pickerOpen) return null
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) closePicker() }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="market-picker-title" className="w-full max-w-sm rounded-t-3xl bg-paper p-5 pb-7 text-ink shadow-2xl sm:rounded-3xl sm:pb-5">
        <div className="flex items-start justify-between gap-4">
          <div><h2 id="market-picker-title" className="font-display text-lg uppercase tracking-wide">Where are you shopping from?</h2><p className="mt-1 text-sm text-muted">Prices, and how we deliver, depend on the country.</p></div>
          <button type="button" onClick={closePicker} aria-label="Close" className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-full hover:bg-panel"><svg viewBox="0 0 24 24" className="size-5" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></button>
        </div>
        <div role="radiogroup" aria-label="Country" className="mt-4 grid max-h-[60vh] gap-2 overflow-y-auto">
          {enabled.map(code => {
            const on = code === market
            return (
              <button key={code} type="button" role="radio" aria-checked={on} onClick={() => { setMarket(code); closePicker() }} className={`flex min-h-14 items-center gap-3 rounded-2xl border px-4 text-left transition-colors ${on ? 'border-brand-ink bg-panel' : 'border-line hover:bg-panel'}`}>
                <Flag code={code} className="h-5 w-7" />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{config.markets[code].name}</span><span className="block text-xs text-muted">{currencyOf(config, code)}</span></span>
                {on && <svg viewBox="0 0 24 24" className="size-5 text-brand-ink" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
