'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { useMarket } from '@/components/market-context'
import { isSoldOut, lowStockLabel, maxQty } from '@/components/stock'
import type { Item } from '@/lib/store-data'
import type { StoreSettings } from '@/lib/types'
import { fadeX, productTitle } from '@/components/ui'
import { lineTotal } from '@/lib/pricing/price'
import { NotifyMe } from './product-help'

// Presentational pieces for the bag, saved-for-later, wishlist and recently-viewed UI.
// All state lives in storefront.tsx; these components only render and report intent.
export type BagLine = { slug: string; variant: number; size: string; qty: number }
export type BagEntry = BagLine & { p: Item }
type Thumb = (p: Item, variant?: number) => ReactNode

const sans = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
const kicker = 'font-display text-xs font-medium uppercase tracking-[.18em]'
const btn = 'font-display uppercase inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium transition-all duration-200 active:scale-[.98]'
const primary = `${btn} bg-brand text-on-brand hover:opacity-85`
const outline = `${btn} border border-line text-ink hover:bg-panel`
const textBtn = 'inline-flex min-h-11 items-center text-sm text-muted underline underline-offset-4 hover:text-ink'
const limitOf = maxQty
const keyOf = (l: BagLine) => `${l.slug}-${l.variant}-${l.size}`
// The edition is part of the title (productTitle), so the detail line only carries colour and size.
const detail = (l: BagEntry) => [l.p.variants[l.variant]?.color, l.size].filter(Boolean).join(' / ')
const onSale = (p: Item) => p.availability === 'available' && Boolean(p.previousPrice && p.previousPrice > p.price)
export const soldOut = isSoldOut

const Glyph = ({ d }: { d: string }) => <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
const paths = {
  bag: 'M5 8h14l2 13H3L5 8ZM9 10V6a3 3 0 1 1 6 0v4',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0',
  minus: 'M5 12h14', plus: 'M12 5v14M5 12h14', right: 'M3 12h17m-6-6 6 6-6 6',
}

export function EmptyState({ icon, title, body, cta, href, compact }: { icon: keyof typeof paths; title: string; body: string; cta?: string; href?: string; compact?: boolean }) {
  return <div className={`flex flex-col items-center rounded-3xl border border-dashed border-line bg-panel/50 px-6 text-center ${compact ? 'py-8' : 'py-12'}`}>
    <span className="grid size-14 place-items-center rounded-full bg-paper text-ink shadow-sm"><Glyph d={paths[icon]} /></span>
    <h3 className="mt-4 font-editorial text-2xl">{title}</h3>
    <p className="mt-2 max-w-xs text-sm text-muted" style={sans}>{body}</p>
    {cta && href && <Link href={href} className={`${primary} mt-5`}>{cta} <Glyph d={paths.right} /></Link>}
  </div>
}

function Stepper({ l, setQty }: { l: BagEntry; setQty: (l: BagLine, v: number) => void }) {
  const max = limitOf(l.p)
  return <div role="group" aria-label={`Quantity for ${productTitle(l.p)}`} className="inline-flex items-center rounded-full border border-line">
    <button disabled={l.qty <= 1} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-panel disabled:opacity-40" aria-label={`Decrease ${l.p.name} quantity`} onClick={() => setQty(l, l.qty - 1)}><Glyph d={paths.minus} /></button>
    <span aria-live="polite" className="min-w-7 text-center text-sm font-medium">{l.qty}</span>
    <button disabled={l.qty >= max} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-panel disabled:opacity-40" aria-label={`Increase ${l.p.name} quantity`} onClick={() => setQty(l, l.qty + 1)}><Glyph d={paths.plus} /></button>
  </div>
}

export function BagLines({ lines, thumb, setQty, onRemove, onSave }: { lines: BagEntry[]; thumb: Thumb; setQty: (l: BagLine, v: number) => void; onRemove: (l: BagLine) => void; onSave: (l: BagLine) => void }) {
  const { fmt: cash } = useMarket()
  return <ul className="divide-y divide-line">{lines.map(l => <li key={keyOf(l)} className="grid grid-cols-[88px_minmax(0,1fr)] gap-4 py-5">
    <Link href={`/shop/${l.slug}`} aria-label={`View ${productTitle(l.p)}`} className="cutout relative block aspect-[4/5] overflow-hidden rounded-2xl bg-[#eeece6]">{thumb(l.p, l.variant)}</Link>
    <div className="min-w-0">
      <div className="flex items-start justify-between gap-3"><Link href={`/shop/${l.slug}`} className="min-w-0 text-sm font-semibold leading-snug hover:underline">{productTitle(l.p)}</Link><p data-price className="shrink-0 text-sm font-semibold" style={sans}>{cash(lineTotal(l.p.price, l.qty))}</p></div>
      <p className="mt-1 text-sm text-muted" style={sans}>{detail(l) || 'One size'}{l.qty > 1 && <span data-price> · {cash(l.p.price)} each</span>}</p>
      {l.qty >= limitOf(l.p) && <p className="mt-1 text-xs text-muted" style={sans}>{lowStockLabel(l.p) ? `${lowStockLabel(l.p)}: that is every one we have.` : 'Maximum quantity for this piece.'}</p>}
      {l.qty < limitOf(l.p) && lowStockLabel(l.p) && <p className="mt-1 text-xs text-warn" style={sans}>{lowStockLabel(l.p)}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1"><Stepper l={l} setQty={setQty} />
        <button className={textBtn} onClick={() => onSave(l)}>Save for later</button>
        <button className={textBtn} onClick={() => onRemove(l)}>Remove</button></div>
    </div>
  </li>)}</ul>
}

/** Bag totals. Shipping comes from the store settings; discount codes are applied (and priced by the server) at checkout. */
export function OrderSummary({ subtotal, count, settings }: { subtotal: number; count: number; settings: StoreSettings }) {
  const { market, fmt: cash } = useMarket()
  // The fee depends on the delivery address (Lagos / rest of Nigeria), which is only known at checkout.
  // Outside Nigeria the delivery fee is quoted per order, and the free-shipping threshold is a naira amount that does not apply.
  const nigeria = market === 'NG'
  const free = nigeria && settings.freeShippingThreshold > 0 && subtotal >= settings.freeShippingThreshold
  return <dl className="mt-5 grid gap-2 border-t border-line pt-5 text-sm" style={sans}>
    <div className="flex justify-between"><dt className="text-muted">Subtotal ({count} {count === 1 ? 'item' : 'items'})</dt><dd data-price className="font-medium">{cash(subtotal)}</dd></div>
    <div className="flex justify-between"><dt className="text-muted">Shipping</dt><dd className="font-medium">{free ? 'Free' : nigeria ? 'At checkout' : 'Quoted after you order'}</dd></div>
    <div className="flex justify-between"><dt className="text-muted">Discount code</dt><dd className="font-medium">At checkout</dd></div>
    <div className="mt-2 flex justify-between border-t border-line pt-3 text-base font-semibold"><dt>{free ? 'Estimated total' : 'Total before shipping'}</dt><dd data-price>{cash(subtotal)}</dd></div>
  </dl>
}

export function SavedLater({ items, thumb, onMove, onRemove, showEmpty }: { showEmpty?: boolean; items: BagEntry[]; thumb: Thumb; onMove: (l: BagLine) => void; onRemove: (l: BagLine) => void }) {
  const { fmt: cash } = useMarket()
  if (!items.length && !showEmpty) return null
  return <section aria-label="Saved for later" className="mt-8 border-t border-line pt-6">
    <p className={kicker}>Saved for later{items.length ? ` · ${items.length}` : ''}</p>
    {!items.length ? <div className="mt-4"><EmptyState compact icon="clock" title="Nothing saved for later" body="Use “Save for later” on a bag item to park it here without losing it." /></div> :
      <ul className="mt-2 divide-y divide-line">{items.map(l => <li key={keyOf(l)} className="grid grid-cols-[64px_minmax(0,1fr)] gap-3 py-4">
        <div className="cutout relative aspect-[4/5] overflow-hidden rounded-xl bg-[#eeece6]">{thumb(l.p, l.variant)}</div>
        <div className="min-w-0"><div className="flex justify-between gap-2"><Link href={`/shop/${l.slug}`} className="min-w-0 text-sm font-semibold hover:underline">{productTitle(l.p)}</Link><span data-price className="shrink-0 text-sm" style={sans}>{cash(l.p.price)}</span></div>
          <p className="text-sm text-muted" style={sans}>{[detail(l), l.qty > 1 ? `Qty ${l.qty}` : ''].filter(Boolean).join(' · ')}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-4"><button className={`${outline} mt-1 min-h-10 px-4`} onClick={() => onMove(l)}>Move to bag</button><button className={textBtn} onClick={() => onRemove(l)}>Remove</button></div></div>
      </li>)}</ul>}
  </section>
}

export function UndoBar({ label, onUndo }: { label: string; onUndo: () => void }) {
  return <div role="status" className="sticky bottom-3 z-10 mt-4 flex items-center justify-between gap-3 rounded-full bg-brand py-1 pr-1 pl-5 text-on-brand shadow-lg" style={sans}>
    <span className="min-w-0 truncate text-sm">{label}</span>
    <button className="min-h-11 shrink-0 rounded-full bg-paper px-5 text-sm font-semibold text-ink" onClick={onUndo}>Undo</button>
  </div>
}

export function RecentRow({ items, thumb, title = 'Recently viewed', onOpen }: { items: Item[]; thumb: Thumb; title?: string; onOpen?: (p: Item) => void }) {
  const { fmt: cash } = useMarket()
  if (!items.length) return null
  return <section aria-label={title} className="mt-8">
    <p className={kicker}>{title}</p>
    <ul className={`${fadeX} -mx-5 mt-4 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0`}>{items.map(p => <li key={p.slug} className="w-32 shrink-0 snap-start sm:w-36">
      <Link href={`/shop/${p.slug}`} onClick={() => onOpen?.(p)} className="block">
        <span className="cutout relative block aspect-[4/5] overflow-hidden rounded-xl bg-[#eeece6]">{thumb(p)}</span>
        <span className="mt-2 line-clamp-2 block text-[13px] font-semibold leading-snug">{productTitle(p)}</span><span data-price className="block text-[13px] text-muted" style={sans}>{cash(p.price)}</span>
      </Link></li>)}</ul>
  </section>
}

export function WishlistView({ items, thumb, onRemove, onMove }: { items: Item[]; thumb: Thumb; onRemove: (p: Item) => void; onMove: (p: Item, size: string) => void }) {
  const [picking, setPicking] = useState('')
  const { fmt: cash } = useMarket()
  if (!items.length) return <div className="mx-auto mt-8 max-w-xl"><EmptyState icon="heart" title="Your wishlist is empty" body="Tap the heart on any piece to keep it here. We’ll hold your favourites on this browser." cta="Find your favourites" href="/shop" /></div>
  return <ul className="mt-8 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-8 md:grid-cols-[repeat(3,minmax(0,1fr))] lg:grid-cols-[repeat(4,minmax(0,1fr))]">{items.map(p => {
    const out = soldOut(p), sizes = p.variants[0]?.sizes ?? []
    return <li key={p.slug} className="min-w-0">
      <div className="relative">
        <Link href={`/shop/${p.slug}`} aria-label={`View ${productTitle(p)}`} className={`cutout relative block aspect-[4/5] overflow-hidden rounded-2xl bg-[#eeece6] ${out ? '[&_img]:opacity-60' : ''}`}>{thumb(p)}</Link>
        {out && <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-[#191815] px-3 py-1 text-xs font-medium uppercase tracking-wide text-[#faf7ee] shadow-sm">{p.availability === 'archive' ? 'Archived' : 'Sold out'}</span>}
        <button aria-label={`Remove ${productTitle(p)} from wishlist`} onClick={() => onRemove(p)} className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-full bg-white text-[#191815] shadow-sm hover:bg-[#efebe3]"><svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d={paths.heart} /></svg></button>
      </div>
      <Link href={`/shop/${p.slug}`} className="mt-3 block text-sm font-bold leading-snug hover:underline">{productTitle(p)}</Link>
      <p data-price className="text-sm text-muted" style={sans}>{onSale(p) && <del className="mr-2">{cash(p.previousPrice as number)}</del>}{cash(p.price)}</p>
      {out && p.availability === 'archive' ? <Link href={`/shop/${p.slug}`} className={`${outline} mt-3 w-full px-2 text-xs sm:text-sm`}>View piece</Link> : out ? <NotifyMe compact slug={p.slug} name={productTitle(p)} color={p.variants[0]?.color || undefined} /> : picking === p.slug && sizes.length ? <div role="group" aria-label={`Choose a size for ${p.name}`} className="mt-3 rounded-2xl bg-panel p-3">
        <p className="mb-2 text-xs font-medium" style={sans}>Choose a size</p>
        <div className="flex flex-wrap gap-1.5">{sizes.map(s => <button key={s} className="min-h-10 min-w-10 rounded-full border border-line bg-paper px-2 text-xs font-medium hover:bg-brand hover:text-on-brand" onClick={() => { onMove(p, s); setPicking('') }}>{s}</button>)}</div>
        <button className="mt-1 min-h-10 text-xs text-muted underline underline-offset-4" onClick={() => setPicking('')}>Cancel</button>
      </div> : <button className={`${primary} mt-3 w-full gap-1.5 whitespace-nowrap px-2 text-xs sm:px-3 sm:text-sm`} onClick={() => sizes.length ? setPicking(p.slug) : onMove(p, '')}><span className="max-sm:hidden"><Glyph d={paths.bag} /></span>Move to bag</button>}
    </li>
  })}</ul>
}
