'use client'

// The product page and quick view (ProductDetail), "Complete the look" and the home-page trust strip.
import Link from 'next/link'
import { useRef, useState } from 'react'
import { isSoldOut, maxQty } from '@/components/stock'
import type { StoreSettings } from '@/lib/types'
import type { Item } from '@/lib/store-data'
import { NotifyMe, RatingLine, SizeHelp, StockHint, TrustRow } from './product-help'
import { button, kicker, outline, pageWidth, plain, primary, productTitle } from '@/components/ui'
import { useMarket } from '@/components/market-context'
import { Icon, Picture, Lightbox, images, type AddFn, type Selection } from './storefront-parts'
import { sumLines } from '@/lib/pricing/price'

export function CompleteLook({ pieces, add }: { pieces: Item[]; add: AddFn }) {
  const { fmt: cash } = useMarket()
  const [pick, setPick] = useState<Record<string, string>>({})
  const boxes = useRef<Record<string, HTMLDivElement | null>>({})
  const needs = (p: Item) => (p.variants[0]?.sizes.length ?? 0) > 0
  const ready = pieces.every(p => !needs(p) || pick[p.slug])
  const total = sumLines(pieces.map(p => ({ unit: p.price, qty: 1 })))
  const addOne = (p: Item) => add(p, 0, pick[p.slug] ?? '', 1, boxes.current[p.slug]?.getBoundingClientRect())
  if (pieces.length < 2) return null
  return <section aria-label="Complete the look" className="mt-14 border-t border-line pt-8">
    <p className={`${kicker} text-muted`}>In this look · {pieces.length} pieces</p>
    <h2 className="mt-2 font-editorial text-4xl">Complete the look</h2>
    <div className="mt-6 grid gap-6 sm:grid-cols-3">{pieces.map(p => <div key={p.slug} className="max-sm:grid max-sm:grid-cols-[96px_minmax(0,1fr)] max-sm:items-start max-sm:gap-4">
      <div ref={el => { boxes.current[p.slug] = el }} className="cutout relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#eeece6]"><Picture photo={images(p)[0]} /></div>
      <div className="min-w-0"><p className="mt-3 text-sm font-bold max-sm:mt-0">{productTitle(p)}</p><p data-price className="text-sm text-muted">{cash(p.price)}</p>
      {needs(p) ? <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label={`Size for ${productTitle(p)}`}>{p.variants[0].sizes.map(s => <button key={s} aria-pressed={pick[p.slug] === s} onClick={() => setPick(o => ({ ...o, [p.slug]: s }))} className={`min-h-9 min-w-9 rounded-full border px-1.5 text-xs ${pick[p.slug] === s ? 'border-ink bg-panel font-bold' : 'border-line'}`}>{s}</button>)}</div> : <p className="mt-2 text-xs text-muted">One size</p>}
      <button className={`${outline} mt-3 w-full disabled:opacity-50`} disabled={needs(p) && !pick[p.slug]} onClick={() => addOne(p)}>Add</button></div>
    </div>)}</div>
    <button className={`${primary} mt-6 w-full disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto`} disabled={!ready} onClick={() => pieces.forEach(addOne)}>Complete the look · <span data-price>{cash(total)}</span></button>
    {!ready && <p className="mt-2 text-sm text-muted">Choose a size for each piece to complete the look.</p>}
  </section>
}

export function ProductDetail({ selection, add, wishlist, saved, related, open, settings, full }: { selection: Selection; add: AddFn; wishlist: (p: Item) => void; saved: boolean; related: Item[]; open: (p: Item) => void; settings: StoreSettings; full?: boolean }) {
  const { item: p } = selection
  const { market, name: marketName, fmt: cash, paused } = useMarket()
  const [v, variant] = useState(selection.variant)
  const [size, setSize] = useState('')
  const [qty, quantity] = useState(1)
  const [frame, setFrame] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [added, setAdded] = useState(false)
  const [viewer, setViewer] = useState(false)
  const touch = useRef(0)
  const box = useRef<HTMLButtonElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const photos = images(p, v)
  const sizes = p.variants[v]?.sizes ?? []
  const available = !isSoldOut(p)
  const archived = p.availability !== 'available'
  const top = maxQty(p)
  const title = productTitle(p)
  const sale = !archived && Boolean(p.previousPrice && p.previousPrice > p.price)
  return <>
    <div className={`grid gap-7 ${full ? 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-14' : 'md:grid-cols-2'}`}>
      <div className="min-w-0">
        {full ? <div className="relative">
          {/* Phones: a swipeable strip, one photo at a time. From lg: every photo stacked in a two-column editorial grid. */}
          <div ref={strip} onScroll={e => { const el = e.currentTarget; if (photos.length > 1) setFrame(Math.max(0, Math.min(photos.length - 1, Math.round(el.scrollLeft / (el.scrollWidth / photos.length))))) }} className="flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] lg:grid lg:grid-cols-2 lg:gap-3 lg:overflow-visible [&::-webkit-scrollbar]:hidden">
            {photos.map((photo, i) => <button key={photo.url} type="button" aria-label={`Enlarge image ${i + 1} of ${photos.length}`} onClick={() => { setFrame(i); setViewer(true) }} className={`cutout group relative block aspect-[4/5] shrink-0 snap-center overflow-hidden bg-[#eeece6] ${photos.length > 1 ? 'w-[88%]' : 'w-full'} rounded-2xl lg:w-auto lg:rounded-3xl ${i === 0 || (i === photos.length - 1 && photos.length % 2 === 0) ? 'lg:col-span-2 lg:aspect-[5/6]' : ''} ${available ? '' : '[&>img]:opacity-60'}`}><Picture photo={photo} eager={i === 0} zoom /></button>)}
          </div>
          {!available && <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-[#191815] px-3 py-1 text-xs font-medium uppercase tracking-wide text-[#faf7ee] shadow-sm">{archived ? 'Archived' : 'Sold out'}</span>}
          <button type="button" aria-label="View full screen" onClick={() => setViewer(true)} className="absolute top-3 right-3 z-10 inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 text-xs font-semibold uppercase tracking-wider text-[#191815] shadow-sm hover:bg-[#efebe3]">Full screen</button>
          {photos.length > 1 && <p aria-hidden="true" className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/45 px-3 py-1 text-xs tracking-widest text-white backdrop-blur-sm lg:hidden">{frame + 1} / {photos.length}</p>}
          {viewer && photos.length > 0 && <Lightbox photos={photos} start={frame} close={() => setViewer(false)} />}
        </div> : <>
        <div className="relative">
          <button ref={box} type="button" aria-label={zoom ? 'Zoom out' : 'Enlarge product image'} aria-pressed={zoom} onTouchStart={e => { touch.current = e.touches[0].clientX }} onTouchEnd={e => { const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 45) setFrame(i => Math.max(0, Math.min(photos.length - 1, i + (dx < 0 ? 1 : -1)))) }} onClick={() => setZoom(!zoom)} className={`group cutout relative block aspect-[4/5] w-full overflow-hidden rounded-2xl bg-[#eeece6] ${zoom ? '[&>img]:scale-150' : ''} ${available ? '' : '[&>img]:opacity-60'}`}><Picture photo={photos[frame]} zoom /></button>
          {!available && <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-[#191815] px-3 py-1 text-xs font-medium uppercase tracking-wide text-[#faf7ee] shadow-sm">{archived ? 'Archived' : 'Sold out'}</span>}
          <button type="button" aria-label="View full screen" onClick={() => setViewer(true)} className="absolute top-3 right-3 z-10 inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 text-xs font-semibold uppercase tracking-wider text-[#191815] shadow-sm hover:bg-[#efebe3]">Full screen</button>
          {viewer && photos.length > 0 && <Lightbox photos={photos} start={frame} close={() => setViewer(false)} />}
        </div>
        {photos.length > 1 && <div className="mt-3 flex gap-2">{photos.map((photo, i) => <button key={photo.url} onClick={() => { setFrame(i); setZoom(false) }} aria-label={`View image ${i + 1}`} aria-pressed={i === frame} className={`cutout relative h-20 w-16 overflow-hidden rounded-lg bg-[#eeece6] ${i === frame ? 'ring-2 ring-ink' : 'ring-1 ring-line'}`}><Picture photo={photo} /></button>)}</div>}
        </>}
      </div>
      <div className={`min-w-0 self-start ${full ? 'lg:sticky lg:top-24' : ''}`}>
        <p className={`${kicker} text-muted`}>{p.availability === 'available' ? p.categories[0] ?? 'The showroom' : 'The archive'}</p>
        {full ? <h1 className="mt-2 font-editorial text-4xl leading-[1.05] lg:text-5xl">{title}</h1> : <h3 className="mt-2 font-editorial text-4xl leading-tight">{title}</h3>}
        {p.reference && title === p.name && <p className="mt-2 text-sm text-muted">{p.reference}</p>}
        <div><RatingLine slug={p.slug} /></div>
        <p data-price className="mt-4 text-lg">{sale && <del className="mr-2 text-muted">{cash(p.previousPrice as number)}</del>}{cash(p.price)}</p>
        {!available && <>
          <div role="status" className="mt-4 rounded-2xl border border-line bg-panel px-4 py-3"><p className="font-display text-sm uppercase tracking-wider text-ink">{archived ? 'Archived · no longer available' : 'Sold out for now'}</p><p className="mt-1 text-sm text-muted" style={plain}>{archived ? 'This piece has left the showroom and cannot be added to your bag.' : 'It cannot be added to your bag right now. Leave your email below and we will tell you when it is back.'}</p></div>
          {archived ? <Link href="/shop" className={`${primary} mt-4 w-full`}>Shop what is available <Icon name="right"/></Link> : <NotifyMe slug={p.slug} name={title} color={p.variants[v]?.color || undefined} />}
        </>}
        {p.description && <p className="mt-5 leading-relaxed text-muted">{p.description}</p>}
        {p.variants.some(x => x.color) && <div className="mt-6"><p className={kicker}>Colorway</p><div className="mt-2 flex flex-wrap gap-2">{p.variants.map((x, i) => <button key={i} aria-pressed={v === i} onClick={() => { variant(i); setFrame(0); setSize(''); setZoom(false); setAdded(false); strip.current?.scrollTo({ left: 0, top: 0 }) }} className={`min-h-11 rounded-full border px-3 text-sm ${v === i ? 'border-ink bg-panel' : 'border-line'}`}>{x.color ?? 'Original'}</button>)}</div></div>}
        <div className="mt-5"><p className={kicker}>Size</p>{sizes.length ? <div className="mt-2 flex flex-wrap gap-2">{sizes.map(s => <button key={s} disabled={!available} onClick={() => setSize(s)} aria-pressed={s === size} className={`min-h-11 min-w-11 rounded-full border px-2 text-sm disabled:cursor-not-allowed disabled:text-muted disabled:line-through disabled:opacity-60 ${s === size ? 'border-ink bg-panel' : 'border-line'}`}>{s}</button>)}</div> : <p className="mt-2 text-sm text-muted">One size</p>}{available && sizes.length > 0 && <SizeHelp sizes={sizes} />}{available && <StockHint stock={p.stock} />}</div>
        {available && <div className="sticky bottom-24 z-10 mt-5 flex flex-wrap gap-2 bg-paper py-3 max-sm:-mx-5 max-sm:border-t max-sm:border-line max-sm:px-5 sm:static sm:py-0 xl:bottom-0"><div role="group" aria-label="Quantity" className="flex h-12 items-center rounded-full border border-line"><button type="button" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => quantity(Math.max(1, qty - 1))} className="grid size-11 place-items-center rounded-full disabled:opacity-40"><Icon name="minus" /></button><output aria-live="polite" className="min-w-6 text-center text-base">{qty}</output><button type="button" aria-label="Increase quantity" disabled={qty >= top} onClick={() => quantity(Math.min(top, qty + 1))} className="grid size-11 place-items-center rounded-full disabled:opacity-40"><Icon name="plus" /></button></div><button disabled={paused || Boolean(sizes.length && !size)} onClick={() => { add(p, v, size, qty, box.current?.getBoundingClientRect(), false, true); setAdded(true) }} className={`${primary} flex-1 disabled:cursor-not-allowed disabled:bg-panel disabled:text-muted`}>{paused ? 'Orders open soon' : sizes.length && !size ? 'Select a size' : added ? 'Add another' : 'Add to Bag'}</button></div>}
        {available && <TrustRow settings={settings} />}
        <button className={`${outline} mt-4 w-full`} aria-pressed={saved} onClick={() => wishlist(p)}><Icon name="heart" fill={saved}/>{saved ? 'Saved to wishlist' : 'Save to wishlist'}</button>
        {full ? <div className="mt-8 border-t border-line">
          {(p.fit || p.fabric) && <details className="group border-b border-line"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-display text-sm uppercase tracking-wider [&::-webkit-details-marker]:hidden">Fit &amp; fabric<span aria-hidden="true" className="text-lg leading-none transition-transform group-open:rotate-45">+</span></summary><p className="pb-4 text-sm leading-relaxed text-muted" style={plain}>{[p.fit, p.fabric].filter(Boolean).join(' · ')}</p></details>}
          <details className="group border-b border-line"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-display text-sm uppercase tracking-wider [&::-webkit-details-marker]:hidden">Delivery &amp; returns<span aria-hidden="true" className="text-lg leading-none transition-transform group-open:rotate-45">+</span></summary><div className="grid gap-1 pb-4 text-sm leading-relaxed text-muted" style={plain}><p>{market !== 'NG' ? `Delivery to ${marketName} is quoted for each order.` : settings.freeShippingThreshold > 0 ? `Free delivery on orders over ${cash(settings.freeShippingThreshold)}.` : 'Delivery is calculated at checkout.'}{market === 'NG' && settings.pickupEnabled ? ' Store pickup is available.' : ''}</p><p><Link href="/shipping-returns" className="inline-flex min-h-11 items-center underline underline-offset-4">Shipping &amp; returns</Link></p></div></details>
          <details className="group border-b border-line"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-display text-sm uppercase tracking-wider [&::-webkit-details-marker]:hidden">Sizing<span aria-hidden="true" className="text-lg leading-none transition-transform group-open:rotate-45">+</span></summary><p className="pb-4 text-sm leading-relaxed text-muted" style={plain}>Not sure which size? <Link href="/size-guide" className="inline-flex min-h-11 items-center underline underline-offset-4">Open the size guide</Link></p></details>
        </div> : <>
        {(p.fit || p.fabric) && <details className="mt-4 border-b border-line"><summary className="py-3">Fit & fabric</summary><p className="pb-4 text-sm text-muted">{[p.fit, p.fabric].filter(Boolean).join(' · ')}</p></details>}
        <div className="mt-2 flex flex-wrap gap-x-5 text-sm underline underline-offset-4"><Link href="/size-guide" className="inline-flex min-h-11 items-center">Size guide</Link><Link href="/shipping-returns" className="inline-flex min-h-11 items-center">Shipping & returns</Link>{!full && <Link href={`/shop/${p.slug}`} className="inline-flex min-h-11 items-center">Full product page</Link>}</div>
        </>}
      </div>
    </div>
    {full && <CompleteLook pieces={[...(available ? [p] : []), ...related.slice(0, available ? 2 : 3)]} add={add} />}
    {!full && related.length > 0 && <div className="mt-9 border-t border-line pt-5"><p className={kicker}>You may also like</p><div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">{related.map(r => <button className="text-left text-sm" key={r.slug} onClick={() => open(r)}><div className="cutout relative mb-2 aspect-[4/5] overflow-hidden rounded-xl bg-[#eeece6]"><Picture photo={images(r)[0]} /></div><span className="block font-semibold leading-snug">{productTitle(r)}</span><span data-price>{cash(r.price)}</span></button>)}</div></div>}
  </>
}

/** Slim reassurance strip (home): a headline and one short line each, with no prices. Prices live in the product page's trust row. */
export function TrustStrip() {
  const items: [string, string, string][] = [
    ['M3 7h11v9H3z M14 10h4l3 3v3h-7 M7 19a1.5 1.5 0 1 0 0-.01 M17 19a1.5 1.5 0 1 0 0-.01', 'Free delivery', 'On qualifying orders'],
    ['M3 6h18v12H3z M3 10h18', 'Easy payment', 'Simple, secure checkout'],
    ['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z M9.5 10a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', 'Track order', 'Follow it to your door'],
    ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2', '24/7 availability', 'Shop any time, day or night'],
  ]
  return <section aria-label="Why shop with Belluxe" className="border-y border-line bg-panel">
    <ul className={`${pageWidth} grid gap-5 py-7 sm:grid-cols-2 sm:gap-8 sm:py-9 lg:grid-cols-4 lg:gap-6`}>
      {items.map(([d, t, s]) => <li key={t} className="flex items-start gap-3.5 sm:justify-center">
        <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-paper"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></span>
        <span className="min-w-0 sm:max-w-[16rem]"><b className="block font-display text-sm uppercase tracking-wider">{t}</b><span className="mt-0.5 block text-sm text-muted">{s}</span></span>
      </li>)}
    </ul>
  </section>
}
