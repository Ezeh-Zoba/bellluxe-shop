'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Campaign, Item, Photo } from '@/lib/store-data'
import { AccountPanel, CheckoutFlow, ContactForm, Faq, Newsletter, OrderConfirmation, OrdersPanel } from './extra-pages'

const glyphs = {
  search: 'M21 21l-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  user: 'M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  bag: 'M5 8h14l2 13H3L5 8ZM9 10V6a3 3 0 1 1 6 0v4',
  moon: 'M20.5 15A8.5 8.5 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z',
  sun: 'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  right: 'M3 12h17m-6-6 6 6-6 6', left: 'M21 12H4m6-6-6 6 6 6',
  menu: 'M3 7h18M3 12h18M3 17h18', close: 'm5 5 14 14M19 5 5 19',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', sliders: 'M3 6h18M3 12h18M3 18h18M7 4v4m10 2v4M9 16v4',
}
type Glyph = keyof typeof glyphs
const iconClass = 'inline-flex min-h-11 min-w-11 items-center justify-center transition-colors hover:bg-current/5'
const kicker = 'text-sm font-semibold uppercase tracking-[.22em]'
const pageWidth = 'mx-auto w-full max-w-[1600px] px-5 sm:px-9 lg:px-14'
const title = 'font-editorial text-5xl leading-[1.02] sm:text-6xl'
const button = 'inline-flex min-h-12 items-center justify-center gap-3 px-5 text-sm font-semibold uppercase tracking-[.12em] transition-colors'
const primary = `${button} bg-ink text-paper hover:bg-muted`
const outline = `${button} border border-line text-ink hover:bg-panel`
const inputClass = 'min-h-11 w-full border border-line bg-paper px-3 text-sm text-ink'
const original = 'https://bellsluxury.com'
const cash = (value: number) => `$${value.toFixed(2)}`
const nav = [['Shop', '/shop'], ['New Arrivals', '/shop?category=New+Arrivals'], ['Collections', '/collections'], ['Clothing', '/shop?category=Clothing'], ['Accessories', '/shop?category=Accessories'], ['About', '/about']]
type Line = { slug: string; variant: number; size: string; qty: number }
type Selection = { item: Item; variant: number }

function Icon({ name, fill = false }: { name: Glyph; fill?: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>
}
function Wordmark() {
  return <span className="inline-flex flex-col items-center leading-none"><span className="font-editorial text-[30px] font-bold tracking-[-.055em]">BELLUXE</span><span className="mt-1 text-xs font-semibold tracking-[.35em]">STUDIOS</span></span>
}
function Picture({ photo, cover, eager, zoom = false }: { photo?: Photo | null; cover?: boolean; eager?: boolean; zoom?: boolean }) {
  const [failed, fail] = useState<string>()
  return photo && failed !== photo.url ? <Image src={photo.url} alt={photo.alt} fill preload={eager} sizes={cover ? '100vw' : '(max-width:640px) 75vw, (max-width:1024px) 45vw, 32vw'} draggable={false} onError={() => fail(photo.url)} className={`${cover ? 'object-cover' : 'object-contain'} ${zoom ? 'transition-transform duration-500 group-hover:scale-110' : ''}`} /> :
    <div className="absolute inset-0 grid place-items-center bg-[#ded9ce] px-4 text-center text-sm font-medium tracking-wide text-[#342f27]">Belluxe Studios · Image unavailable</div>
}
function Drawer({ title: label, children, close, wide, dark }: { title: string; children: ReactNode; close: () => void; wide?: boolean; dark: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const active = document.activeElement as HTMLElement | null
    dialog?.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { dialog?.close(); document.body.style.overflow = old; active?.focus() }
  }, [])
  return <dialog ref={ref} data-theme={dark ? 'dark' : 'light'} aria-label={label} onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === e.currentTarget) close() }} className={`fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full ${wide ? 'sm:max-w-[780px]' : 'sm:max-w-[480px]'} bg-paper text-ink backdrop:bg-black/55`}>
    <div className="min-h-full">
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-paper px-5 py-3 sm:px-7"><h2 className="font-editorial text-2xl">{label}</h2><button type="button" aria-label="Close panel" className={iconClass} onClick={close}><Icon name="close" /></button></div>
      <div className="p-5 sm:p-7">{children}</div>
    </div>
  </dialog>
}

const images = (p: Item, v = 0) => p.variants[v]?.photos.length ? p.variants[v].photos : p.photos.length ? p.photos : p.variants[0]?.photos ?? []

function ProductDetail({ selection, add, wishlist, saved, related, open, full }: { selection: Selection; add: (p: Item, variant: number, size: string, qty: number) => void; wishlist: (p: Item) => void; saved: boolean; related: Item[]; open: (p: Item) => void; full?: boolean }) {
  const { item: p } = selection
  const [v, variant] = useState(selection.variant)
  const [size, setSize] = useState('')
  const [qty, quantity] = useState(1)
  const [frame, setFrame] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [added, setAdded] = useState(false)
  const touch = useRef(0)
  const photos = images(p, v)
  const sizes = p.variants[v]?.sizes ?? []
  const available = p.availability === 'available' && p.stock !== 0
  const merchant = p.variants[v]?.source ?? p.source
  return <>
    <div className="grid gap-7 md:grid-cols-2">
      <div>
        <button type="button" aria-label={zoom ? 'Zoom out' : 'Enlarge product image'} aria-pressed={zoom} onTouchStart={e => { touch.current = e.touches[0].clientX }} onTouchEnd={e => { const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 45) setFrame(i => Math.max(0, Math.min(photos.length - 1, i + (dx < 0 ? 1 : -1)))) }} onClick={() => setZoom(!zoom)} className={`group relative block aspect-[4/5] w-full overflow-hidden bg-white ${zoom ? '[&>img]:scale-150' : ''}`}><Picture photo={photos[frame]} zoom /></button>
        {photos.length > 1 && <div className="mt-3 flex gap-2">{photos.map((photo, i) => <button key={photo.url} onClick={() => { setFrame(i); setZoom(false) }} aria-label={`View image ${i + 1}`} aria-pressed={i === frame} className={`relative size-16 bg-white ${i === frame ? 'ring-1 ring-ink' : 'border border-line'}`}><Picture photo={photo} /></button>)}</div>}
      </div>
      <div className="self-start">
        <p className={`${kicker} text-muted`}>{available ? p.categories[0] ?? 'The showroom' : 'The archive'}</p>
        {full ? <h1 className="mt-2 font-editorial text-4xl leading-tight">{p.name}</h1> : <h3 className="mt-2 font-editorial text-4xl leading-tight">{p.name}</h3>}
        {p.reference && <p className="mt-2 text-sm text-muted">{p.reference}</p>}
        <p className="mt-4 text-lg">{p.previousPrice && <del className="mr-2 text-muted">{cash(p.previousPrice)}</del>}{cash(p.price)} USD</p>
        {p.description && <p className="mt-5 leading-relaxed text-muted">{p.description}</p>}
        {p.variants.some(x => x.color) && <div className="mt-6"><p className={kicker}>Colorway</p><div className="mt-2 flex flex-wrap gap-2">{p.variants.map((x, i) => <button key={i} aria-pressed={v === i} onClick={() => { variant(i); setFrame(0); setSize(''); setZoom(false); setAdded(false) }} className={`min-h-11 border px-3 text-sm ${v === i ? 'border-ink bg-panel' : 'border-line'}`}>{x.color ?? 'Original'}</button>)}</div></div>}
        {available && <div className="mt-5"><p className={kicker}>Size</p>{sizes.length ? <div className="mt-2 flex flex-wrap gap-2">{sizes.map(s => <button key={s} onClick={() => setSize(s)} aria-pressed={s === size} className={`min-h-11 min-w-11 border px-2 text-sm ${s === size ? 'border-ink bg-panel' : 'border-line'}`}>{s}</button>)}</div> : <p className="mt-2 text-sm text-muted">Size information is not listed.</p>}</div>}
        {available && <div className="sticky bottom-0 z-10 mt-5 flex flex-wrap gap-2 bg-paper py-3 max-sm:-mx-5 max-sm:border-t max-sm:border-line max-sm:px-5 sm:static sm:py-0"><label className="flex h-12 items-center gap-2 border border-line px-2 text-sm">Qty <input type="number" min={1} max={Math.min(p.stock ?? 10, 10)} value={qty} onChange={e => quantity(Math.max(1, Math.min(p.stock ?? 10, 10, Number(e.target.value))))} className="w-11 bg-transparent" /></label><button disabled={Boolean(sizes.length && !size)} onClick={() => { add(p, v, size, qty); setAdded(true) }} className={`${primary} flex-1 disabled:cursor-not-allowed disabled:bg-panel disabled:text-muted`}>{added ? 'Add another' : 'Add to Bag'}</button></div>}
        {!available && <p className="mt-5 text-sm text-muted">Sold out · Not available to purchase.</p>}
        {available && merchant && <a className={`${outline} mt-2 w-full`} href={merchant}>Buy on original site <Icon name="right"/></a>}
        <button className={`${outline} mt-2 w-full`} aria-pressed={saved} onClick={() => wishlist(p)}><Icon name="heart" fill={saved}/>{saved ? 'Saved to wishlist' : 'Save to wishlist'}</button>
        {(p.fit || p.fabric) && <details className="mt-4 border-b border-line"><summary className="py-3">Fit & fabric</summary><p className="pb-4 text-sm text-muted">{[p.fit, p.fabric].filter(Boolean).join(' · ')}</p></details>}
        <div className="mt-4 flex flex-wrap gap-5 text-sm underline underline-offset-4"><Link href="/size-guide">Size guide</Link><Link href="/shipping-returns">Shipping & returns</Link>{!full && <Link href={`/shop/${p.slug}`}>Full product page</Link>}</div>
      </div>
    </div>
    {related.length > 0 && <div className="mt-9 border-t border-line pt-5"><p className={kicker}>You may also like</p><div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">{related.map(r => <button className="text-left text-sm" key={r.slug} onClick={() => open(r)}><div className="relative mb-2 aspect-square bg-white"><Picture photo={images(r)[0]} /></div>{r.name} · {cash(r.price)}</button>)}</div></div>}
  </>
}

export default function Storefront({ products, edits, route, item, edit }: { products: Item[]; edits: Campaign[]; route: string; item?: Item | null; edit?: Campaign | null }) {
  const [dark, setDark] = useState(false)
  const [bag, setBag] = useState<Line[]>([])
  const [saved, setSaved] = useState<string[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const [ready, setReady] = useState(false)
  const [panel, setPanel] = useState('')
  const [selected, choose] = useState<Selection | null>(null)
  const [drag, setDrag] = useState<Selection | null>(null)
  const [over, setOver] = useState(false)
  const [active, setActive] = useState(-1)
  const [slide, setSlide] = useState(0)
  const [toast, setToast] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rail = useRef<HTMLDivElement>(null)
  const ptr = useRef('mouse')
  const [prog, setProg] = useState(0)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All Products')
  const [status, setStatus] = useState(route === 'archive' ? 'archive' : 'available')
  const [sort, setSort] = useState('Featured')
  const [color, setColor] = useState('')
  const [sizeFilter, setSizeFilter] = useState('')
  const [collection, setCollection] = useState('')
  const [price, setPrice] = useState('')
  const [sale, setSale] = useState(false)
  useEffect(() => {
    try {
      setDark(localStorage.getItem('belluxe-theme') === 'dark')
      setBag(JSON.parse(localStorage.getItem('belluxe-bag') ?? '[]'))
      setSaved(JSON.parse(localStorage.getItem('belluxe-saved') ?? '[]'))
      setRecent(JSON.parse(localStorage.getItem('belluxe-recent') ?? '[]'))
    } catch { /* A restricted browser can still use this session. */ }
    const sync = () => setCategory(new URLSearchParams(location.search).get('category') ?? 'All Products')
    sync(); setReady(true)
    window.addEventListener('popstate', sync)
    return () => { window.removeEventListener('popstate', sync); if (timer.current) clearTimeout(timer.current) }
  }, [])
  useEffect(() => { if (ready) { try {
    localStorage.setItem('belluxe-theme', dark ? 'dark' : 'light')
    localStorage.setItem('belluxe-bag', JSON.stringify(bag))
    localStorage.setItem('belluxe-saved', JSON.stringify(saved))
    localStorage.setItem('belluxe-recent', JSON.stringify(recent))
  } catch { /* Session state remains usable. */ } } }, [ready, dark, bag, saved, recent])
  function notify(text: string) { setToast(text); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 2800) }
  const available = products.filter(p => p.availability === 'available' && p.stock !== 0)
  const railItems = [...available].sort((a, b) => Number(b.variants.length > 1) - Number(a.variants.length > 1)).flatMap(p => (p.variants.length ? p.variants : [null]).map((_, variant) => ({ item: p, variant })))
  const campaigns = edits.filter(e => e.hero)
  const campaign = campaigns[slide] ?? edits[0]
  const lines = bag.flatMap(l => { const p = available.find(p => p.slug === l.slug); return p ? [{ ...l, p }] : [] })
  const recentItems = recent.filter(x => x !== item?.slug).flatMap(x => products.find(p => p.slug === x) ?? []).slice(0, 4)
  const count = lines.reduce((n, l) => n + l.qty, 0)
  const subtotal = lines.reduce((n, l) => n + l.qty * Math.round(l.p.price * 100), 0) / 100
  function add(p: Item, variant: number, size: string, qty = 1) {
    if (!available.some(x => x.slug === p.slug)) return
    const limit = Math.min(p.stock ?? 10, 10)
    setBag(old => {
      const match = old.find(l => l.slug === p.slug && l.variant === variant && l.size === size)
      return match ? old.map(l => l === match ? { ...l, qty: Math.min(limit, l.qty + qty) } : l) : [...old, { slug: p.slug, variant, size, qty }]
    })
    notify('Shopping bag updated')
  }
  function wish(p: Item) { const exists = saved.includes(p.slug); setSaved(old => exists ? old.filter(s => s !== p.slug) : [...old, p.slug]); notify(exists ? 'Removed from wishlist' : 'Saved to wishlist') }
  const noteRecent = (slug: string) => setRecent(r => [slug, ...r.filter(x => x !== slug)].slice(0, 8))
  useEffect(() => { if (item) noteRecent(item.slug) }, [item])
  function open(p: Item, variant = 0) { noteRecent(p.slug); choose({ item: p, variant }); setPanel('Quick view') }
  function dismiss() { setPanel(''); choose(null) }
  function setQty(line: Line, value: number) {
    setBag(old => old.flatMap(l => l.slug === line.slug && l.variant === line.variant && l.size === line.size ? value > 0 ? [{ ...l, qty: value }] : [] : [l]))
  }
  const relevant = (p: Item) => available.filter(x => x.slug !== p.slug).sort((a, b) => Number(b.collection === p.collection) - Number(a.collection === p.collection)).slice(0, 3)
  const base = products.filter(p => (status === 'available' ? p.availability === 'available' && p.stock !== 0 : p.availability === 'archive' || p.stock === 0) && (!edit || p.collection === edit.slug))
  const results = base.filter(p => (category === 'All Products' || (category === 'New Arrivals' ? p.fresh : category === 'Clothing' ? !p.categories.includes('Accessories') : p.categories.some(c => c === category))) && (!price || p.price <= Number(price)) && (!sale || Boolean(p.previousPrice && p.previousPrice > p.price)) && (!collection || p.collection === collection) && (!color && !sizeFilter || p.variants.some(v => (!color || color === v.color) && (!sizeFilter || v.sizes.includes(sizeFilter)))))
    .sort((a, b) => sort === 'Price: Low to High' ? a.price - b.price : sort === 'Price: High to Low' ? b.price - a.price : sort === 'A–Z' ? a.name.localeCompare(b.name) : sort === 'Z–A' ? b.name.localeCompare(a.name) : sort === 'Newest First' ? b.date.localeCompare(a.date) : sort === 'Oldest First' ? a.date.localeCompare(b.date) : Number(b.featured) - Number(a.featured))
  const clear = () => { setCategory('All Products'); setPrice(''); setColor(''); setSizeFilter(''); setCollection(''); setSale(false); setSort('Featured'); setStatus(route === 'archive' ? 'archive' : 'available') }
  const syncCategory = (href: string) => {
    if (route === 'shop' && href.split('?')[0] === '/shop') {
      setCategory(new URLSearchParams(href.split('?')[1]).get('category') ?? 'All Products')
    }
  }

  function card(p: Item, variant = 0, i?: number) {
    const railed = i !== undefined
    return <article key={`${p.slug}-${variant}`} onPointerEnter={e => { if (railed && e.pointerType === 'mouse') setActive(i) }} onPointerDown={e => { ptr.current = e.pointerType }} onClickCapture={e => { if (railed && ptr.current === 'touch' && active !== i) { e.preventDefault(); e.stopPropagation(); setActive(i) } }} onPointerLeave={e => { if (railed && e.pointerType === 'mouse') setActive(-1) }} className={railed ? `group w-[75%] max-w-[330px] shrink-0 snap-start transition-all duration-300 ease-out sm:w-[38%] lg:w-[calc((100%-3.75rem)/4)] ${active === i ? 'relative z-10 -translate-y-3 scale-[1.04]' : active >= 0 ? 'scale-[.95] opacity-75' : ''}` : 'group min-w-0'}>
      <div className={`relative overflow-hidden bg-[#f0eee8] ${railed ? 'aspect-[1.04]' : 'aspect-[4/5]'} ${railed && active === i ? 'shadow-xl' : ''}`}>
        <button onClick={() => open(p, variant)} aria-label={`Quick view: ${p.name}${p.variants[variant]?.color ? ` — ${p.variants[variant]?.color}` : ''}`} draggable={p.availability === 'available'} onDragStart={e => { e.dataTransfer.setData('text/plain', p.slug); e.dataTransfer.effectAllowed = 'copy'; setDrag({ item: p, variant }) }} onDragEnd={() => { setDrag(null); setOver(false) }} className="absolute inset-0 w-full overflow-hidden bg-white">
          <Picture photo={images(p, variant)[0]} zoom />
        </button>
        {(p.availability === 'archive' || p.fresh && !railed) && <span className="pointer-events-none absolute top-3 left-3 bg-white px-2 py-1 text-xs font-semibold tracking-wide text-[#191815]">{p.availability === 'archive' ? 'SOLD OUT' : 'NEW ARRIVAL'}</span>}
        <button aria-label={`${saved.includes(p.slug) ? 'Remove from' : 'Add to'} wishlist: ${p.name}`} aria-pressed={saved.includes(p.slug)} onClick={() => wish(p)} className={`${iconClass} absolute top-2 right-2 rounded-full bg-white text-[#191815] hover:bg-[#efebe3]`}><Icon name="heart" fill={saved.includes(p.slug)} /></button>
      </div>
      <div className="mt-2 flex items-start justify-between gap-2">
        <div className="min-w-0 py-2"><Link href={`/shop/${p.slug}`} className="text-sm font-bold tracking-[.035em] hover:underline">{p.name}</Link><p className="mt-1 text-sm text-muted">{[p.variants[variant]?.color ?? p.reference, railed && active === i ? p.variants[variant]?.sizes.join(' / ') : null].filter(Boolean).join(' · ') || p.categories[0]}</p><p className="mt-1 text-sm">{p.previousPrice && <del className="mr-2 text-muted">{cash(p.previousPrice)}</del>}{cash(p.price)}</p></div>
        <button aria-label={`Quick ${p.availability === 'available' ? 'add' : 'view'}: ${p.name}`} className={`${iconClass} mt-1 rounded-full border border-line`} onClick={() => open(p, variant)}><Icon name="plus" /></button>
      </div>
    </article>
  }
  function drop(e: React.DragEvent) {
    e.preventDefault()
    if (!drag) return
    const { item, variant } = drag
    if (item.variants[variant]?.sizes.length) open(item, variant)
    else add(item, variant, '')
    setDrag(null); setOver(false)
  }
  const bagView = (checkout = false) => <div>
    {!lines.length ? <div className="py-10"><p className="mb-5 text-muted">Your bag is empty.</p><Link className={primary} href="/shop">Explore the shop <Icon name="right" /></Link></div> :
      <><div className="divide-y divide-line">{lines.map(l => <div key={`${l.slug}-${l.variant}-${l.size}`} className="flex gap-4 py-4"><div className="relative size-20 shrink-0 bg-white"><Picture photo={images(l.p, l.variant)[0]} /></div><div className="flex-1"><Link href={`/shop/${l.slug}`} className="text-sm font-bold">{l.p.name}</Link><p className="text-sm text-muted">{[l.p.variants[l.variant]?.color ?? l.p.reference, l.size].filter(Boolean).join(' / ')}</p><p className="text-sm">{cash(l.p.price * l.qty)}</p><div className="flex items-center"><button className={iconClass} aria-label={`Decrease ${l.p.name} quantity`} onClick={() => setQty(l, l.qty - 1)}><Icon name="minus"/></button><span className="text-sm">{l.qty}</span><button disabled={l.qty >= Math.min(l.p.stock ?? 10, 10)} className={`${iconClass} disabled:opacity-50`} aria-label={`Increase ${l.p.name} quantity`} onClick={() => setQty(l, l.qty + 1)}><Icon name="plus"/></button><button className="min-h-11 px-2 text-sm underline" onClick={() => setQty(l, 0)}>Remove</button></div>{checkout && (l.p.variants[l.variant]?.source || l.p.source) && <a className="inline-flex min-h-11 items-center text-sm underline" href={l.p.variants[l.variant]?.source ?? l.p.source ?? '#'}>View on original store</a>}</div></div>)}</div>
      <div className="mt-5 border-t border-line pt-5"><div className="mb-4"><p className="text-sm">{subtotal >= 150 ? 'You’ve unlocked free standard shipping.' : `${cash(150 - subtotal)} away from free standard shipping`}</p><div className="mt-2 h-1 bg-line" role="progressbar" aria-label="Progress to free shipping" aria-valuemin={0} aria-valuemax={150} aria-valuenow={Math.min(subtotal, 150)}><div className="h-1 bg-ink transition-[width] duration-300" style={{ width: `${Math.min(100, subtotal / 150 * 100)}%` }}/></div><p className="mt-1 text-xs text-muted">Threshold is a placeholder.</p></div><div className="flex justify-between font-semibold"><span>Subtotal</span><span>{cash(subtotal)} USD</span></div><p className="mt-2 text-sm text-muted">{checkout ? 'This bag is a preview. Items don’t transfer automatically. Select each item on the original store to complete a purchase there.' : 'Shipping and taxes are calculated by the original store.'}</p>{!checkout && <Link className={`${primary} mt-5 w-full`} href="/checkout">Review checkout <Icon name="right"/></Link>}</div></>}
  </div>

  const section = (index: string, heading: string, sub?: string) => <><p className={`${kicker} text-muted`}>{index}</p><h1 className={`${title} mt-3`}>{heading}</h1>{sub && <p className="mt-4 max-w-lg text-muted">{sub}</p>}</>
  const editorial = <section className={`${pageWidth} py-16 sm:py-24`}><div className="grid min-h-[460px] md:grid-cols-[1.14fr_1fr]"><div className="relative min-h-80 overflow-hidden bg-[#433a30]"><Picture photo={campaign?.image} cover /></div><div className="flex flex-col justify-center bg-panel px-7 py-14 sm:px-12 lg:px-20"><p className={`${kicker} text-muted`}>02 / Studio Journal</p><h2 className={`${title} mt-5`}>Beyond the<br/><em>garment.</em></h2><p className="mt-5 max-w-sm leading-relaxed text-muted">A closer look at the forms, contrasts and details that shape the Belluxe showroom.</p><Link className={`${outline} mt-6 self-start`} href="/lookbook">Explore the lookbook <Icon name="right" /></Link></div></div></section>

  return <div data-theme={dark ? 'dark' : 'light'} className="min-h-screen bg-paper font-sans text-ink">
    <div className="flex min-h-9 items-center justify-center bg-[#1b1a17] px-4 py-2 text-center text-xs font-semibold tracking-[.23em] text-[#faf7ee]">KNOWLEDGE IS POWER <span className="mx-3 text-[#c6ab83]">✦</span> EST. 2020</div>
    <header className="sticky top-0 z-30 border-b border-line bg-paper">
      <div className={`${pageWidth} grid min-h-[72px] grid-cols-[1fr_auto_1fr] items-center lg:grid-cols-[auto_1fr_auto]`}>
        <button aria-label="Open menu" className={`${iconClass} justify-self-start lg:hidden`} onClick={() => setPanel('Menu')}><Icon name="menu"/></button>
        <Link href="/" aria-label="Belluxe Studios home" className="flex min-h-11 items-center"><Wordmark /></Link>
        <nav aria-label="Main navigation" className="hidden items-center justify-center gap-5 lg:flex xl:gap-8">{nav.map(([name, href]) => <Link key={name} className="inline-flex min-h-11 items-center text-sm font-medium hover:underline hover:underline-offset-4" onNavigate={() => syncCategory(href)} href={href}>{name}</Link>)}</nav>
        <div className="flex items-center justify-end">
          <button className={iconClass} aria-label="Search" onClick={() => { setSearch(''); setPanel('Search') }}><Icon name="search"/></button>
          <Link href="/account" aria-label="Account" className={`${iconClass} max-lg:hidden`}><Icon name="user"/></Link>
          <Link href="/wishlist" aria-label="Wishlist" className={`${iconClass} max-lg:hidden`}><Icon name="heart"/></Link>
          <button className={`${iconClass} max-lg:hidden`} aria-label="Dark mode" aria-pressed={dark} onClick={() => setDark(!dark)}><Icon name={dark ? 'sun' : 'moon'}/></button>
          <button aria-label={`Shopping bag, ${count} items`} className={`${iconClass} gap-1`} onClick={() => setPanel('Shopping bag')} onDragOver={e => { if (drag) e.preventDefault() }} onDrop={drop}><Icon name="bag"/><span className="text-sm">{count}</span></button>
        </div>
      </div>
    </header>

    <main>
      {route === 'home' && <>
        <section aria-label="Campaign" className="relative isolate flex min-h-[560px] items-center overflow-hidden bg-[#362e24] text-[#fffaf0] sm:min-h-[590px] lg:min-h-[min(43vw,660px)]">
          {campaign?.image && <Picture key={campaign.image.url} photo={campaign.image} cover eager />}
          <div className="absolute inset-0 bg-linear-to-r from-[#181510]/92 via-[#181510]/40 to-transparent max-sm:via-[#181510]/62"/>
          <div className={`${pageWidth} relative py-20`}>
            <div className="max-w-[640px]">
              <div className="flex items-center gap-3"><span className="h-px w-8 bg-[#d2b997]"/><p className="text-sm font-semibold uppercase tracking-[.24em] text-[#f0d4ae]">{campaign?.eyebrow || 'Belluxe Studios / Campaign 01'}</p></div>
              <h1 className="mt-6 font-editorial text-[clamp(3.65rem,6.8vw,7rem)] font-medium leading-[.98] tracking-[-.045em]">{slide === 0 ? <>Knowledge<br/>Is <em className="text-[#e7d3b5]">Power.</em></> : campaign?.title}</h1>
              <p className="mt-6 max-w-md text-base leading-relaxed text-[#fbf3e6]">{campaign?.description || 'Contemporary streetwear, seen through the lens of Belluxe Studios.'}</p>
              <div className="mt-8 flex flex-wrap gap-3"><Link href={campaign ? `/collections/${campaign.slug}` : '/shop'} className={`${button} bg-[#f8f4e9] text-[#191815] hover:bg-white`}>Shop Collection <Icon name="right"/></Link><Link href="/lookbook" className={`${button} border border-[#f8f4e9]/70 text-white hover:bg-white/15`}>Discover More</Link></div>
            </div>
          </div>
          <div className="absolute bottom-4 right-5 flex items-center gap-4 sm:right-10"><span className="text-sm font-semibold tracking-[.16em]">0{slide + 1} / 0{Math.max(campaigns.length, 1)}</span>{campaigns.length > 1 && <button className={iconClass} aria-label="Next campaign" onClick={() => setSlide((slide + 1) % campaigns.length)}><Icon name="right"/></button>}</div>
        </section>

        <section id="clothing-rail" className="border-y border-line bg-panel">
          <div className={`${pageWidth} pt-11 pb-8 sm:pt-14 sm:pb-12`}>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><p className={`${kicker} text-muted`}>01 / The Digital Showroom</p><h2 className={`${title} mt-2`}>The Clothing Rail</h2><p className="mt-3 text-sm text-muted">Swipe to browse. Select a piece for a closer look.</p></div>
              <div className="flex gap-2"><button className={`${iconClass} rounded-full border border-line`} aria-label="Previous garments" onClick={() => rail.current?.scrollBy({ left: -Math.min(rail.current.clientWidth * .72, 340), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}><Icon name="left"/></button><button className={`${iconClass} rounded-full border border-line`} aria-label="Next garments" onClick={() => rail.current?.scrollBy({ left: Math.min(rail.current.clientWidth * .72, 340), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}><Icon name="right"/></button></div>
            </div>
            <div className="relative mt-5 h-px bg-line" aria-hidden="true"><span className="absolute top-1/2 h-[3px] -translate-y-1/2 bg-ink transition-[left] duration-150" style={{ width: '18%', left: `${prog * 82}%` }}/></div>
            <div ref={rail} onScroll={e => { const t = e.currentTarget; setProg(t.scrollLeft / Math.max(1, t.scrollWidth - t.clientWidth)) }} className="flex snap-x snap-mandatory gap-5 overflow-x-auto pt-5 pb-4">{railItems.map(({ item, variant }, i) => card(item, variant, i))}{!railItems.length && <p className="py-8 text-muted">The rail is being prepared. Check back for the next edit.</p>}</div>
          </div>
        </section>

        <section className={`${pageWidth} pt-16 sm:pt-24`}><div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className={`${kicker} text-muted`}>The latest edit</p><h2 className={`${title} mt-3`}>New Arrivals</h2></div><Link href="/shop?category=New+Arrivals" className={outline}>View all arrivals <Icon name="right"/></Link></div><div className="grid auto-cols-[72%] grid-flow-col gap-5 overflow-x-auto sm:auto-cols-[44%] lg:auto-cols-[calc((100%-3.75rem)/4)]">{available.filter(p => p.fresh).slice(0, 4).map(p => card(p))}</div>{!available.some(p => p.fresh) && <p className="text-muted">Explore the current pieces in the shop.</p>}</section>
        {editorial}
        <section className="bg-[#22201b] px-5 py-18 text-center text-[#faf6ed] sm:py-24"><p className={kicker}>Belluxe Studios · Est. 2020</p><h2 className="mx-auto mt-4 max-w-3xl font-editorial text-5xl sm:text-7xl">Knowledge Is <em>Power.</em></h2><Link href="/about" className={`${button} mt-7 border border-[#e2d3b9]`}>Our story <Icon name="right"/></Link></section>
      </>}

      {item && <div className={`${pageWidth} py-12 sm:py-20`}><Link className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm" href={item.availability === 'archive' ? '/archive' : '/shop'}><Icon name="left"/> Back to {item.availability === 'archive' ? 'archive' : 'shop'}</Link><ProductDetail selection={{ item, variant: 0 }} add={add} wishlist={wish} saved={saved.includes(item.slug)} related={relevant(item)} open={open} full/>{recentItems.length > 0 && <div className="mt-12 border-t border-line pt-6"><p className={kicker}>Recently viewed</p><div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">{recentItems.map(r => card(r))}</div></div>}</div>}

      {!item && (route === 'shop' || route === 'archive' || edit) && <section className={`${pageWidth} py-12 sm:py-20`}>
        {edit?.image && <div className="relative mb-10 min-h-72 overflow-hidden sm:min-h-100"><Picture photo={edit.image} cover /></div>}
        {section(edit?.eyebrow ?? 'The Belluxe showroom', edit?.title ?? (route === 'archive' ? 'The Archive' : 'Shop the collection'), edit?.description ?? (route === 'archive' ? 'Past pieces from Belluxe Studios. These items are no longer available.' : 'Explore the current Belluxe Studios edit. All prices in USD.'))}
        <div className="mt-8 flex flex-wrap items-center gap-2 border-b border-line pb-4">
          {['All Products', 'New Arrivals', 'Clothing', 'Shirts', 'Tees', 'Accessories'].map(c => <button key={c} aria-pressed={c === category} onClick={() => setCategory(c)} className={`${button} px-3 ${c === category ? 'bg-ink text-paper' : 'border border-line hover:bg-panel'}`}>{c}</button>)}
          <Link href={route === 'archive' ? '/shop' : '/archive'} className={`${outline} px-3`}>{route === 'archive' ? 'In stock' : 'Archive'}</Link>
        </div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 py-4"><p aria-live="polite" className="text-sm text-muted">{results.length} {results.length === 1 ? 'product' : 'products'}</p><div className="flex flex-wrap items-center gap-2"><button className={outline} onClick={() => setPanel('Filters')}><Icon name="sliders"/> Filters</button><select aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value)} className="min-h-12 border border-line bg-paper px-3 text-sm">{['Featured', 'Newest First', 'Oldest First', 'Price: Low to High', 'Price: High to Low', 'A–Z', 'Z–A'].map(s => <option key={s}>{s}</option>)}</select></div></div>
        <div className="mb-5 flex flex-wrap gap-2">{[[category !== 'All Products' ? category : '', () => setCategory('All Products')], [color, () => setColor('')], [sizeFilter, () => setSizeFilter('')], [collection ? edits.find(e => e.slug === collection)?.title : '', () => setCollection('')], [price ? `Up to ${cash(Number(price))}` : '', () => setPrice('')], [sale ? 'On sale' : '', () => setSale(false)], [status !== (route === 'archive' ? 'archive' : 'available') ? status : '', () => setStatus(route === 'archive' ? 'archive' : 'available')]].map(([label, action]) => label ? <button key={String(label)} className="min-h-11 border border-line px-3 text-sm" onClick={action as () => void}> {String(label)} ×</button> : null)}</div>
        {results.length ? <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:gap-x-7">{results.map(p => card(p))}</div> : <div className="border border-line p-8"><p>No products match these filters.</p><button className={`${outline} mt-4`} onClick={clear}>Clear all filters</button></div>}
      </section>}

      {(route === 'collections' && !edit || route === 'lookbook') && <section className={`${pageWidth} py-12 sm:py-20`}>{section('Belluxe Studios / Editorial', route === 'lookbook' ? 'The Lookbook' : 'Collections', 'Campaigns and curated selections from the studio.')}<div className="mt-8 grid gap-7 md:grid-cols-2">{edits.map(e => <article key={e.slug}><Link href={`/collections/${e.slug}`} className="group relative block aspect-[4/3] overflow-hidden bg-panel"><Picture photo={e.image} cover zoom /></Link><h2 className="mt-4 font-editorial text-3xl">{e.title}</h2><p className="mt-2 text-sm text-muted">{available.filter(p => p.collection === e.slug).length} available products</p><Link className={`${outline} mt-4`} href={`/collections/${e.slug}`}>Shop collection <Icon name="right"/></Link></article>)}</div>{route === 'lookbook' && <div className="mt-12 grid grid-cols-2 gap-5 md:grid-cols-3">{available.slice(0, 3).map(p => card(p))}</div>}</section>}

      {route === 'about' && <><section className={`${pageWidth} py-16 sm:py-24`}>{section('Belluxe — Est. 2020', 'Knowledge Is Power.', 'Belluxe Studios is the digital showroom of Bellsluxury by Olamibells. Explore a collection rooted in contemporary streetwear and the belief that knowledge is power.')}<Link className={`${primary} mt-6`} href="/shop">Explore the collection <Icon name="right"/></Link></section>{editorial}</>}

      {route === 'wishlist' && <section className={`${pageWidth} py-16`}>{section('Your edit', 'Wishlist', 'Saved on this browser.')}<div className="mt-8 grid grid-cols-2 gap-5 md:grid-cols-3">{products.filter(p => saved.includes(p.slug)).map(p => card(p))}</div>{!saved.length && <Link href="/shop" className={`${primary} mt-4`}>Find your favorites <Icon name="right"/></Link>}</section>}
      {route === 'checkout' && <CheckoutFlow lines={lines} subtotal={subtotal} />}
      {route === 'order-confirmation' && <OrderConfirmation />}
      {route === 'account-orders' && <OrdersPanel />}
      {route === 'cart' && <section className={`${pageWidth} py-16`}><div className="max-w-xl">{section('The Belluxe showroom', 'Shopping bag', 'Your bag is saved in this browser.')}<div className="mt-5">{bagView()}</div></div></section>}
      {route === 'account' && <AccountPanel />}
      {false && <section className={`${pageWidth} py-16`}>{section('Customer service', 'Your account', 'To sign in, register or view existing orders, visit your account on the original Bellsluxury store.')}<a className={`${primary} mt-6`} href={`${original}/my-account-3/`}>Open original store account <Icon name="right"/></a></section>}
      {route === 'faq' && <Faq />}
      {route === 'contact' && <ContactForm />}
      {['shipping-returns','size-guide'].includes(route) && <section className={`${pageWidth} py-16`}>{section('Client services', { faq: 'Frequently asked questions', contact: 'Contact', 'shipping-returns': 'Shipping & returns', 'size-guide': 'Size guide' }[route] ?? 'Client services', { faq: 'Prices are shown in USD. This showroom offers a local shopping bag; purchases are completed separately on the original store.', contact: 'For order questions, use your account on the original store.', 'shipping-returns': 'Confirm delivery rates, estimates and returns eligibility with the original store before purchasing.', 'size-guide': 'Measurements are not published for all pieces. No sizes have been assumed where information is missing.' }[route])}<a className={`${outline} mt-6`} href={route === 'size-guide' ? `${original}/shop-3/` : `${original}/my-account-3/`}>Visit the original store <Icon name="right"/></a></section>}
    </main>

    {!['checkout', 'order-confirmation'].includes(route) && <Newsletter />}

    <footer className="border-t border-line bg-panel"><div className={`${pageWidth} grid gap-9 py-12 sm:grid-cols-[1.35fr_1fr_1fr]`}><div><Link href="/" aria-label="Home"><Wordmark/></Link><p className="mt-4 text-sm text-muted">Knowledge Is Power — Est. 2020</p></div>{[['Explore', ['Shop', '/shop'], ['Collections', '/collections'], ['The Archive', '/archive'], ['The Lookbook', '/lookbook']], ['Client services', ['Contact', '/contact'], ['Shipping & returns', '/shipping-returns'], ['Size guide', '/size-guide'], ['FAQ', '/faq']]].map(([label, ...links]) => <div key={String(label)}><h2 className={kicker}>{label}</h2><div className="mt-2 flex flex-col items-start">{(links as string[][]).map(([name, href]) => <Link className="inline-flex min-h-11 items-center text-sm text-muted hover:text-ink hover:underline" key={name} href={href}>{name}</Link>)}</div></div>)}</div><div className={`${pageWidth} flex flex-wrap items-center justify-between gap-2 border-t border-line py-3 text-sm text-muted`}><span>© {new Date().getFullYear()} Bellsluxury by Olamibells</span><button className={`${iconClass} gap-2 px-2`} aria-pressed={dark} onClick={() => setDark(!dark)}><Icon name={dark ? 'sun' : 'moon'}/>{dark ? 'Light mode' : 'Dark mode'} · USD $</button></div></footer>

    <button onClick={() => setPanel('Shopping bag')} onDragOver={e => { if (drag) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={drop} aria-label={`Open shopping bag, ${count} items`} className={`fixed right-4 bottom-4 z-40 flex min-h-12 items-center gap-2 rounded-full border px-4 text-sm font-semibold shadow-md transition-transform sm:right-7 sm:bottom-7 ${over ? 'scale-110 border-[#231d14] bg-[#e4c89f] text-[#231d14]' : drag ? 'border-[#e4c89f] bg-[#29231b] text-white' : 'border-line bg-ink text-paper'}`}><Icon name="bag"/>{drag ? 'Drop into bag' : <><span className="hidden sm:inline">Bag</span><span>{count}</span></>}</button>
    <p role="status" className={`pointer-events-none fixed bottom-20 right-4 z-50 rounded-sm bg-ink px-4 py-2 text-sm text-paper ${toast ? '' : 'sr-only'}`}>{toast}</p>

    {panel && <Drawer title={panel} close={dismiss} wide={panel === 'Quick view'} dark={dark}>
      {panel === 'Menu' && <nav aria-label="Mobile navigation" className="flex flex-col">{[...nav, ['Wishlist', '/wishlist'], ['Account', '/account']].map(([name, href]) => <Link key={href} className="flex min-h-12 items-center justify-between border-b border-line" onNavigate={() => { syncCategory(href); dismiss() }} href={href}>{name}<Icon name="right"/></Link>)}<button className={`${outline} mt-5`} aria-pressed={dark} onClick={() => setDark(!dark)}><Icon name={dark ? 'sun' : 'moon'}/>{dark ? 'Light mode' : 'Dark mode'}</button></nav>}
      {panel === 'Search' && <div><label className="text-sm font-semibold">Find a piece<input className={`${inputClass} mt-2`} type="search" autoFocus placeholder="Search the collection…" value={search} onChange={e => setSearch(e.target.value)}/></label><div className="mt-5">{products.filter(p => `${p.name} ${p.reference ?? ''} ${p.variants.map(v => v.color).join(' ')}`.toLowerCase().includes(search.toLowerCase().trim())).slice(0, 9).map(p => <button key={p.slug} className="flex w-full items-center justify-between gap-3 border-b border-line py-2 text-left text-sm" onClick={() => open(p)}><span className="relative size-12 shrink-0 bg-white"><Picture photo={images(p)[0]}/></span><span className="flex-1">{p.name}{p.reference ? ` · ${p.reference}` : ''}</span><span>{cash(p.price)}</span></button>)}{!products.some(p => `${p.name} ${p.reference ?? ''} ${p.variants.map(v => v.color).join(' ')}`.toLowerCase().includes(search.toLowerCase().trim())) && <p className="text-sm text-muted">No pieces found.</p>}</div></div>}
      {panel === 'Shopping bag' && bagView()}
      {panel === 'Quick view' && selected && <ProductDetail key={`${selected.item.slug}-${selected.variant}`} selection={selected} add={add} wishlist={wish} saved={saved.includes(selected.item.slug)} related={relevant(selected.item)} open={open}/>}
      {panel === 'Filters' && <div className="grid gap-5">
        <label className="grid gap-2 text-sm font-semibold">Availability<select value={status} onChange={e => setStatus(e.target.value)} className={inputClass}><option value="available">In stock</option><option value="archive">Sold out / archive</option></select></label>
        <label className="grid gap-2 text-sm font-semibold">Collection<select value={collection} onChange={e => setCollection(e.target.value)} className={inputClass}><option value="">All collections</option>{edits.map(x => <option key={x.slug} value={x.slug}>{x.title}</option>)}</select></label>
        <label className="grid gap-2 text-sm font-semibold">Colorway<select value={color} onChange={e => setColor(e.target.value)} className={inputClass}><option value="">All colorways</option>{[...new Set(base.flatMap(p => p.variants.map(v => v.color).filter(Boolean)))].map(c => c && <option key={c}>{c}</option>)}</select></label>
        <label className="grid gap-2 text-sm font-semibold">Size<select value={sizeFilter} onChange={e => setSizeFilter(e.target.value)} className={inputClass}><option value="">All listed sizes</option>{[...new Set(base.flatMap(p => p.variants.flatMap(v => v.sizes)))].map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="grid gap-2 text-sm font-semibold">Maximum price (USD)<input value={price} onChange={e => setPrice(e.target.value)} type="number" min="0" className={inputClass} placeholder="No maximum"/></label>
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={sale} onChange={e => setSale(e.target.checked)}/> Sale items only</label>
        <button onClick={dismiss} className={primary}>View {results.length} products</button><button onClick={clear} className={outline}>Clear all filters</button>
      </div>}
    </Drawer>}
  </div>
}
