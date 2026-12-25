'use client'

import Image from 'next/image'
import Link from 'next/link'
import { StoreFooter } from './store-footer'
import { JournalBanner } from './journal-banner'
import { CookieSettingsButton } from '@/components/cookie-consent'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BagProvider } from '@/components/bag-context'
import { useMarket } from '@/components/market-context'
import { MarketButton, MarketRow } from '@/components/market-picker'
import { useToast } from '@/components/toast'
import { isLowStock, isSoldOut, lowStockLabel, maxQty } from '@/components/stock'
import { CONTACT_EMAIL } from '@/lib/brand-contact'
import type { Look, StoreSettings } from '@/lib/types'
import type { Campaign, Item, Photo } from '@/lib/store-data'
import { BrandGallery } from './brand-gallery'
import { BrandVideo } from './brand-video'
import { DEFAULT_HOME_VIDEO } from '@/lib/video-embed'
import CursorFollower from './cursor-follower'
import Hero from './hero'
import ReviewsPage from './reviews-page'
import { AboutStory, ShippingReturns, SizeGuide } from './info-pages'
import { Lookbook } from './lookbook'
import SearchPanel, { searchProducts } from './search-panel'
import { BagLines, EmptyState, OrderSummary, RecentRow, SavedLater, WishlistView } from './bag-parts'
import { button, checkClass, fadeX, heading, kicker, outline, pageWidth, plain, plural, primary, productTitle, textareaClass } from '@/components/ui'
import { SelectControl } from '@/components/form-fields'
import { SectionHead } from './section-head'
import { lineTotal } from '@/lib/pricing/price'
import { ContactForm, Faq, Newsletter, useSampleMode } from './extra-pages'
import { HeaderAccount, MenuAccount } from './header-account'
import { PaymentBanner } from './payment-banner'
import { type Glyph, iconClass, title, Socials, chip, nav, type Line, type Selection, Icon, Wordmark, Picture, Drawer, images, BagArt } from './storefront-parts'
import { ProductDetail, TrustStrip } from './product-detail'

export default function Storefront({ products: catalog, edits, looks = [], settings, route, item: rawItem, edit, children }: { products: Item[]; edits: Campaign[]; looks?: Look[]; settings: StoreSettings; route: string; item?: Item | null; edit?: Campaign | null; children?: ReactNode }) {
  const sampleMode = useSampleMode()
  // Prices follow the shopper's market. `catalog` is every piece as saved; `products` is what is sold in this market, with `price` already
  // set to that market's price, so everything below reads `.price` as before. `cash` formats in this market's currency.
  const { market, name: marketName, fmt: cash, project, openPicker } = useMarket()
  const products = useMemo(() => catalog.flatMap(p => project(p) ?? []), [catalog, project])
  const item = useMemo(() => (rawItem ? project(rawItem) : rawItem), [rawItem, project])
  const notSoldHere = Boolean(rawItem && !item)
  const [dark, setDark] = useState(false)
  const [bag, setBag] = useState<Line[]>([])
  const [saved, setSaved] = useState<string[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const [later, setLater] = useState<Line[]>([])
  const toast = useToast()
  const [ready, setReady] = useState(false)
  const [panel, setPanel] = useState('')
  const [justAdded, setJustAdded] = useState<{ slug: string; variant: number; size: string } | null>(null)
  const [selected, choose] = useState<Selection | null>(null)
  const [drag, setDrag] = useState<Selection | null>(null)
  const [over, setOver] = useState(false)
  // Which always-visible drop target the dragged piece is over ('' = none). The floating dock keeps using `over`.
  const [dropAt, setDropAt] = useState<'' | 'header' | 'zone'>('')
  const [active, setActive] = useState(-1)
  const rail = useRef<HTMLDivElement>(null)
  // Phones and tablets: the first time the rail scrolls into view it drifts a little and back, a hint that it swipes.
  useEffect(() => {
    const el = rail.current
    if (!el || !matchMedia('(max-width: 1023.98px)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let t1 = 0, t2 = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || el.scrollLeft > 0 || el.scrollWidth <= el.clientWidth) return
      io.disconnect()
      t1 = window.setTimeout(() => {
        el.style.scrollSnapType = 'none' // mandatory snapping would cancel a small nudge
        el.scrollBy({ left: 90, behavior: 'smooth' })
        t2 = window.setTimeout(() => { el.scrollTo({ left: 0, behavior: 'smooth' }); window.setTimeout(() => { el.style.scrollSnapType = '' }, 700) }, 650)
      }, 500)
    }, { threshold: 0.6 })
    io.observe(el)
    return () => { io.disconnect(); window.clearTimeout(t1); window.clearTimeout(t2) }
  }, [route])
  const ptr = useRef('mouse')
  const dock = useRef<HTMLButtonElement>(null)
  const bagButton = useRef<HTMLButtonElement>(null)
  const router = useRouter()
  const [taken, setTaken] = useState(-1)
  const [popped, setPopped] = useState(false)
  const [prog, setProg] = useState(0)
  const [search, setSearch] = useState('')
  const [shopQuery, setShopQuery] = useState('')
  useEffect(() => { const sq = () => setShopQuery(new URLSearchParams(location.search).get('q') ?? ''); sq(); window.addEventListener('popstate', sq); return () => window.removeEventListener('popstate', sq) }, [])
  const [quick, setQuick] = useState('')
  const [note, setNote] = useState('')
  const [gift, setGift] = useState(false)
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
      { const t = localStorage.getItem('belluxe-theme'); setDark(t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) }
      setBag(JSON.parse(localStorage.getItem('belluxe-bag') ?? '[]'))
      setSaved(JSON.parse(localStorage.getItem('belluxe-saved') ?? '[]'))
      setRecent(JSON.parse(localStorage.getItem('belluxe-recent') ?? '[]'))
      setLater(JSON.parse(localStorage.getItem('belluxe-saved-for-later') ?? '[]'))
      { const x = JSON.parse(localStorage.getItem('belluxe-order-extras') ?? '{}') as { gift?: unknown; note?: unknown }; setGift(x.gift === true); setNote(typeof x.note === 'string' ? x.note.slice(0, 300) : '') }
    } catch { /* A restricted browser can still use this session. */ }
    const sync = () => setCategory(new URLSearchParams(location.search).get('category') ?? 'All Products')
    sync(); setReady(true)
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  useEffect(() => { if (ready) { try {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('belluxe-theme', dark ? 'dark' : 'light')
    localStorage.setItem('belluxe-bag', JSON.stringify(bag))
    localStorage.setItem('belluxe-saved', JSON.stringify(saved))
    localStorage.setItem('belluxe-recent', JSON.stringify(recent))
    localStorage.setItem('belluxe-saved-for-later', JSON.stringify(later))
    localStorage.setItem('belluxe-order-extras', JSON.stringify({ gift, note }))
  } catch { /* Session state remains usable. */ } } }, [ready, dark, bag, saved, recent, later, gift, note])
  const available = products.filter(p => !isSoldOut(p))
  const catalogAvailable = catalog.filter(p => !isSoldOut(p))
  const railItems = [...available].sort((a, b) => Number(b.variants.length > 1) - Number(a.variants.length > 1)).flatMap(p => (p.variants.length ? p.variants : [null]).map((_, variant) => ({ item: p, variant })))
  const campaigns = edits.filter(e => e.hero)
  const campaign = campaigns[0] ?? edits[0]
  const lines = bag.flatMap(l => { const p = available.find(p => p.slug === l.slug); return p ? [{ ...l, p }] : [] })
  // Pieces that are for sale but not in this market stay in the bag, set aside, so switching country never silently empties it.
  const setAside = bag.filter(l => catalogAvailable.some(x => x.slug === l.slug) && !available.some(x => x.slug === l.slug))
  const recentItems = recent.filter(x => x !== item?.slug).flatMap(x => products.find(p => p.slug === x) ?? []).slice(0, 4)
  const count = lines.reduce((n, l) => n + l.qty, 0)
  const subtotal = lines.reduce((n, l) => n + l.qty * Math.round(l.p.price * 100), 0) / 100
  // The free-shipping threshold is a naira amount for Nigerian delivery, so it only applies in the Nigerian market.
  const freeAt = market === 'NG' ? settings.freeShippingThreshold : 0
  // The price filter scales with the catalog and the market's currency (whole naira, or dollars / pounds), so it never needs a hardcoded ceiling.
  const priceMax = Math.max(0, ...products.map(p => p.price))
  const priceStep = priceMax > 100000 ? 5000 : priceMax > 20000 ? 1000 : priceMax > 2000 ? 500 : priceMax > 200 ? 10 : 5
  const priceTop = Math.max(priceStep * 2, Math.ceil(priceMax / priceStep) * priceStep)
  // Stock changes between visits: drop bag lines that are no longer for sale and trim quantities to what is left.
  useEffect(() => {
    if (!ready) return
    let gone = 0, trimmed = 0
    const next = bag.flatMap(l => {
      const p = catalogAvailable.find(x => x.slug === l.slug)
      if (!p) { gone++; return [] }
      const qty = Math.min(l.qty, maxQty(p))
      if (qty !== l.qty) trimmed++
      return [{ ...l, qty }]
    })
    if (!gone && !trimmed) return
    setBag(next)
    toast.info(gone ? 'An item in your bag sold out and was removed' : 'Bag quantities were adjusted to what is in stock')
  }, [ready, bag, catalog]) // eslint-disable-line react-hooks/exhaustive-deps
  // `mini`: from the product page's own button, show the compact "Added to bag" sheet instead of a toast.
  function add(p: Item, variant: number, size: string, qty = 1, from?: DOMRect, quiet = false, mini = false) {
    if (settings.ordersPaused) { toast.info('Orders are not open yet. Prices and checkout open soon.'); return }
    if (!available.some(x => x.slug === p.slug)) { toast.error('This piece is sold out.'); return }
    if ((p.variants[variant]?.sizes.length ?? 0) > 0 && !size) { toast.error('Pick a size first.'); return }
    const limit = maxQty(p)
    const have = bag.find(l => l.slug === p.slug && l.variant === variant && l.size === size)?.qty ?? 0
    setBag(old => {
      const match = old.find(l => l.slug === p.slug && l.variant === variant && l.size === size)
      return match ? old.map(l => l === match ? { ...l, qty: Math.min(limit, l.qty + qty) } : l) : [...old, { slug: p.slug, variant, size, qty }]
    })
    fly(images(p, variant)[0], from)
    if (have + qty > limit) toast.error('Maximum quantity for this piece.')
    else if (!quiet && mini && route !== 'cart') { setJustAdded({ slug: p.slug, variant, size }); setPanel('Added to bag') }
    else if (!quiet) toast.success('Added to bag', route === 'cart' ? undefined : { action: { label: 'View bag', onClick: () => setPanel('Shopping bag') } })
  }
  function wish(p: Item) {
    const exists = saved.includes(p.slug)
    setSaved(old => exists ? old.filter(s => s !== p.slug) : [...old, p.slug])
    if (exists) toast.info('Removed from wishlist', { action: { label: 'Undo', onClick: () => setSaved(old => old.includes(p.slug) ? old : [...old, p.slug]) }, duration: 6000 })
    else toast.success('Saved to wishlist')
  }
  const noteRecent = (slug: string) => setRecent(r => [slug, ...r.filter(x => x !== slug)].slice(0, 8))
  useEffect(() => { if (item) noteRecent(item.slug) }, [item])
  // Desktop opens the full product page; phones and tablets get a bottom sheet.
  function open(p: Item, variant = 0) {
    noteRecent(p.slug)
    if (matchMedia('(min-width: 1024px)').matches) { router.push(`/shop/${p.slug}`); return }
    choose({ item: p, variant }); setPanel('Quick view')
  }
  function takeDown(i: number, p: Item, variant: number) {
    setActive(i); setTaken(i)
    setTimeout(() => { setTaken(-1); open(p, variant) }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280)
  }
  // Product image flies into the bag button in the header (the floating bag at the bottom right when it is on screen).
  function fly(photo: Photo | undefined, from?: DOMRect) {
    const dockRect = dock.current?.getBoundingClientRect()
    const to = dockRect && dockRect.width > 0 ? dockRect : bagButton.current?.getBoundingClientRect()
    if (!photo || !from || !to || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = document.createElement('img')
    el.src = photo.url; el.alt = ''
    Object.assign(el.style, { position: 'fixed', left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, objectFit: 'contain', zIndex: '60', pointerEvents: 'none', mixBlendMode: 'multiply' })
    document.body.appendChild(el)
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height * .3 - (from.top + from.height / 2)
    el.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx * .6}px,${dy * .5 - 40}px) scale(.45)`, opacity: .95, offset: .55 }, { transform: `translate(${dx}px,${dy}px) scale(.1)`, opacity: .2 }], { duration: 750, easing: 'cubic-bezier(.45,0,.25,1)' }).onfinish = () => { el.remove(); setPopped(true); setTimeout(() => setPopped(false), 450) }
  }
  function dismiss() { setPanel(''); choose(null) }
  function setQty(line: Line, value: number) {
    setBag(old => old.flatMap(l => l.slug === line.slug && l.variant === line.variant && l.size === line.size ? value > 0 ? [{ ...l, qty: value }] : [] : [l]))
  }
  const sameLine = (a: Line, b: Line) => a.slug === b.slug && a.variant === b.variant && a.size === b.size
  const capQty = (slug: string, qty: number) => { const p = products.find(x => x.slug === slug); return p ? Math.min(maxQty(p), qty) : qty }
  const bare = (l: Line): Line => ({ slug: l.slug, variant: l.variant, size: l.size, qty: l.qty })
  const mergeInto = (list: Line[], raw: Line) => { const line = bare(raw); return list.some(l => sameLine(l, line)) ? list.map(l => sameLine(l, line) ? { ...l, qty: capQty(l.slug, l.qty + line.qty) } : l) : [...list, line] }
  function removeLine(line: Line, name: string) {
    const kept = bare(line)
    setBag(old => old.filter(l => !sameLine(l, line)))
    toast.info(`Removed ${name} from your bag`, { action: { label: 'Undo', onClick: () => setBag(old => mergeInto(old, kept)) }, duration: 6000 })
  }
  function removeLater(line: Line) {
    const kept = bare(line)
    setLater(old => old.filter(l => !sameLine(l, line)))
    toast.info('Removed from saved items', { action: { label: 'Undo', onClick: () => setLater(old => mergeInto(old, kept)) }, duration: 6000 })
  }
  function saveLater(line: Line) { setBag(old => old.filter(l => !sameLine(l, line))); setLater(old => mergeInto(old, line)); toast.success('Saved for later') }
  function laterToBag(line: Line) { setLater(old => old.filter(l => !sameLine(l, line))); setBag(old => mergeInto(old, line)); toast.success('Moved to bag') }
  function wishToBag(p: Item, size: string) { add(p, 0, size, 1, undefined, true); setSaved(old => old.filter(s => s !== p.slug)); toast.success('Moved to bag') }
  const thumb = (p: Item, v = 0) => <Picture photo={images(p, v)[0]} />
  const recentAll = recent.flatMap(x => products.find(p => p.slug === x) ?? []).slice(0, 8)
  const laterLines = later.flatMap(l => { const p = available.find(p => p.slug === l.slug); return p ? [{ ...l, p }] : [] })
  const relevant = (p: Item) => available.filter(x => x.slug !== p.slug).sort((a, b) => Number(b.collection === p.collection) - Number(a.collection === p.collection)).slice(0, 3)
  // Current pieces stay listed when they sell out (badged "Sold out", shown last); the archive holds retired pieces.
  const base = products.filter(p => (status === 'available' ? p.availability === 'available' : p.availability === 'archive') && (!edit || p.collection === edit.slug))
  const matched = shopQuery.trim() ? new Set(searchProducts(base, shopQuery).map(p => p.slug)) : null
  // One predicate for the list and for the live counts in the filter sheet: `o` swaps in the option being counted.
  const fits = (p: Item, o: { collection?: string; color?: string; size?: string } = {}) => { const col = o.collection ?? collection, clr = o.color ?? color, sz = o.size ?? sizeFilter; return (!matched || matched.has(p.slug)) && (category === 'All Products' || (category === 'New Arrivals' ? p.fresh : category === 'Clothing' ? !p.categories.includes('Accessories') : p.categories.some(c => c === category))) && (!price || p.price <= Number(price)) && (!sale || Boolean(p.previousPrice && p.previousPrice > p.price)) && (!col || p.collection === col) && (!clr && !sz || p.variants.some(v => (!clr || clr === v.color) && (!sz || v.sizes.includes(sz)))) }
  const optionCount = (o: { collection?: string; color?: string; size?: string }) => base.filter(p => fits(p, o)).length
  const results = base.filter(p => fits(p))
    .sort((a, b) => Number(isSoldOut(a)) - Number(isSoldOut(b)) || (sort === 'Price: Low to High' ? a.price - b.price : sort === 'Price: High to Low' ? b.price - a.price : sort === 'A–Z' ? a.name.localeCompare(b.name) : sort === 'Z–A' ? b.name.localeCompare(a.name) : sort === 'Newest First' ? b.date.localeCompare(a.date) : sort === 'Oldest First' ? a.date.localeCompare(b.date) : Number(b.featured) - Number(a.featured)))
  // The archive has no "New arrivals" or sales: its chips come from the categories of the retired pieces themselves.
  const categoryChips = route === 'archive' ? ['All Products', ...new Set(base.flatMap(p => p.categories))] : ['All Products', 'New Arrivals', 'Shirts', 'Tees', 'Accessories']
  const activeFilters = [category !== 'All Products', color, sizeFilter, collection, price, sale, status !== (route === 'archive' ? 'archive' : 'available')].filter(Boolean).length
  function clearQuery() { setShopQuery(''); if (shopQuery && new URLSearchParams(location.search).has('q')) history.replaceState(null, '', location.pathname) }
  function seeAll(q: string) {
    const t = q.trim()
    setShopQuery(t); setCategory('All Products'); setPrice(''); setColor(''); setSizeFilter(''); setCollection(''); setSale(false); setStatus(route === 'archive' ? 'archive' : 'available'); setPanel('')
    if (route === 'shop') history.replaceState(null, '', `/shop?q=${encodeURIComponent(t)}`)
    else router.push(`/shop?q=${encodeURIComponent(t)}`)
  }
  const clear = () => { clearQuery(); setCategory('All Products'); setPrice(''); setColor(''); setSizeFilter(''); setCollection(''); setSale(false); setSort('Featured'); setStatus(route === 'archive' ? 'archive' : 'available') }
  const syncCategory = (href: string) => {
    if (route === 'shop' && href.split('?')[0] === '/shop') {
      setCategory(new URLSearchParams(href.split('?')[1]).get('category') ?? 'All Products')
    }
  }

  const fresh = available.filter(p => p.fresh).slice(0, 4)
  const imgRect = (el: HTMLElement) => ((el.closest('article') ?? el.parentElement)?.querySelector('img') as HTMLElement | null)?.getBoundingClientRect()
  function card(p: Item, variant = 0, i?: number) {
    const railed = i !== undefined
    const qkey = `${p.slug}-${variant}`
    const sizesHere = p.variants[variant]?.sizes ?? []
    const out = isSoldOut(p)
    const archived = p.availability !== 'available'
    const name = productTitle(p)
    // Sale pricing is hidden on archived pieces: they are not for sale at any price.
    const sale = !archived && Boolean(p.previousPrice && p.previousPrice > p.price)
    const wished = saved.includes(p.slug)
    const sub = [p.variants[variant]?.color ?? (name === p.name ? p.reference : undefined), railed && active === i && !out ? p.variants[variant]?.sizes.join(' / ') : null].filter(Boolean).join(' · ') || p.categories[0]
    return <article key={`${p.slug}-${variant}`} onPointerEnter={e => { if (railed && e.pointerType === 'mouse') setActive(i) }} onPointerDown={e => { ptr.current = e.pointerType }} onClickCapture={e => { if (railed && ptr.current === 'touch' && active !== i) { e.preventDefault(); e.stopPropagation(); setActive(i) } }} onPointerLeave={e => { if (railed && e.pointerType === 'mouse') setActive(-1) }} className={railed ? `rail-card group w-[78%] max-w-[330px] shrink-0 snap-start transition-all duration-300 ease-out sm:w-[38%] lg:w-[calc((100%-3.75rem)/4)] ${taken === i ? 'translate-y-8 scale-110 opacity-0' : active === i ? 'relative z-10 -translate-y-3 scale-[1.04]' : active >= 0 ? 'scale-[.95] opacity-75' : ''}` : 'group min-w-0'}>
      <div className="cutout relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#eeece6]">
        <button onClick={() => railed ? takeDown(i, p, variant) : open(p, variant)} aria-label={`Quick view: ${name}${p.variants[variant]?.color ? ` — ${p.variants[variant]?.color}` : ''}`} draggable={!out} onDragStart={e => { e.dataTransfer.setData('text/plain', p.slug); e.dataTransfer.effectAllowed = 'copy'; setDrag({ item: p, variant }) }} onDragEnd={() => { setDrag(null); setOver(false); setDropAt('') }} className={`absolute inset-0 w-full overflow-hidden ${out ? '[&_img]:opacity-60' : ''}`}>
          <Picture photo={images(p, variant)[0]} zoom />
        </button>
        {(out || p.fresh && !railed) && <div className="pointer-events-none absolute top-3 left-3 flex max-w-[calc(100%-4.75rem)] flex-col items-start gap-1.5">{out ? <span className="whitespace-nowrap rounded-full bg-[#191815] px-3 py-1 text-xs font-medium uppercase tracking-wide text-[#faf7ee] shadow-sm">{archived ? 'Archived' : 'Sold out'}</span> : <span className="whitespace-nowrap rounded-full bg-white px-3 py-1 text-xs font-medium uppercase tracking-wide text-[#191815] shadow-sm">New</span>}</div>}
        <button aria-label={`${wished ? 'Remove from' : 'Add to'} wishlist: ${name}`} aria-pressed={wished} onClick={() => wish(p)} className={`${iconClass} absolute top-2 right-2 bg-white text-[#191815] shadow-sm hover:bg-[#efebe3]`}><Icon name="heart" fill={wished} /></button>
        {quick === qkey && sizesHere.length > 0 && <div role="group" aria-label={`Choose a size for ${name}`} className="absolute inset-x-2 bottom-2 z-10 rounded-2xl bg-paper/90 p-3 text-ink shadow-lg backdrop-blur-md"><p className="mb-2 text-xs font-medium">Add a size</p><div className="flex flex-wrap gap-1.5">{sizesHere.map(sz => <button key={sz} className="min-h-9 min-w-9 rounded-full border border-line bg-paper px-2 text-xs font-medium hover:bg-brand hover:text-on-brand" onClick={e => { add(p, variant, sz, 1, imgRect(e.currentTarget)); setQuick('') }}>{sz}</button>)}</div></div>}
      </div>
      <div className="mt-3 min-w-0">
        <Link href={`/shop/${p.slug}`} className="-my-1 flex min-h-11 items-center text-sm font-bold leading-snug tracking-[.035em] hover:underline">{name}</Link>
        {sub && <p className="text-sm text-muted">{sub}</p>}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="min-w-0"><p data-price className={`text-sm ${out ? 'text-muted' : ''}`}>{sale && <del className="mr-2 text-muted">{cash(p.previousPrice as number)}</del>}{cash(p.price)}</p>{isLowStock(p) && <p className="whitespace-nowrap text-[13px] text-warn">{lowStockLabel(p)}</p>}</div>
          {out ? <button className="font-display inline-flex min-h-10 shrink-0 items-center rounded-full border border-line px-4 text-xs uppercase tracking-wider hover:bg-panel" aria-label={`${archived ? 'View' : 'Notify me about'} ${name}`} onClick={() => open(p, variant)}>{archived ? 'View' : 'Notify me'}</button>
            : <button aria-label={`Quick add: ${name}`} aria-expanded={quick === qkey} className={`${iconClass} shrink-0 border border-line`} onClick={e => { if (sizesHere.length) setQuick(quick === qkey ? '' : qkey); else add(p, variant, '', 1, imgRect(e.currentTarget)) }}><Icon name={quick === qkey ? 'close' : 'plus'} /></button>}
        </div>
      </div>
    </article>
  }
  function drop(e: React.DragEvent) {
    e.preventDefault()
    if (!drag) return
    const { item, variant } = drag
    if (item.variants[variant]?.sizes.length) open(item, variant)
    else add(item, variant, '', 1, new DOMRect(e.clientX - 60, e.clientY - 60, 120, 120))
    setDrag(null); setOver(false); setDropAt('')
  }
  // Pages where product cards can be dragged (the cards are only draggable with a mouse).
  const canDrag = route === 'home' || route === 'shop' || route === 'archive'
  const might = available.filter(p => !lines.some(l => l.slug === p.slug)).slice(0, 6)
  const mightRail = (page: boolean) => <div className="mt-8 border-t border-line pt-6"><p className={kicker}>You might like</p><div className={`${fadeX} -mx-5 mt-4 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible ${page ? 'lg:grid-cols-6' : 'sm:[&>*:nth-child(n+4)]:hidden'}`}>{might.map(p => <div key={p.slug} className="w-36 shrink-0 snap-start sm:w-auto"><div className="cutout relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#eeece6]"><Link href={`/shop/${p.slug}`} aria-label={`View ${productTitle(p)}`} className="absolute inset-0"><Picture photo={images(p)[0]} /></Link></div><p className="mt-2 break-words text-sm font-semibold leading-snug">{productTitle(p)}</p><p className="text-sm text-muted">{cash(p.price)}</p><button className={`${outline} mt-2 min-h-10 w-full px-3 text-sm`} onClick={e => { if (p.variants[0]?.sizes.length) open(p, 0); else add(p, 0, '', 1, imgRect(e.currentTarget)) }}>{p.variants[0]?.sizes.length ? 'Choose size' : 'Add to bag'}</button></div>)}</div></div>
  // The sheet that follows "Add to Bag" on a product page: what was added, where the bag stands, and the next step.
  const miniView = () => {
    const l = justAdded && lines.find(x => x.slug === justAdded.slug && x.variant === justAdded.variant && x.size === justAdded.size)
    if (!l) return <div><p className="text-muted">Your bag is up to date.</p><button type="button" className={`${primary} mt-4 w-full`} onClick={() => setPanel('Shopping bag')}>View bag</button></div>
    const detail = [l.p.variants[l.variant]?.color, l.size].filter(Boolean).join(' / ')
    return <div role="status" className="grid gap-5">
      <div className="flex gap-4">
        <div className="cutout relative aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-2xl bg-[#eeece6]">{thumb(l.p, l.variant)}</div>
        <div className="min-w-0 flex-1" style={plain}>
          <p className="text-sm font-semibold text-ok"><span aria-hidden="true">✓ </span>Added to your bag</p>
          <p className="mt-1 break-words font-semibold leading-snug">{productTitle(l.p)}</p>
          <p className="text-sm text-muted">{detail ? `${detail} · ` : ''}Qty {l.qty}</p>
          <p data-price className="mt-1 font-semibold">{cash(lineTotal(l.p.price, l.qty))}</p>
        </div>
      </div>
      <div className="rounded-2xl bg-panel p-4" style={plain}>
        <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-muted">Bag · {plural(count, 'item')}</span><span data-price className="font-semibold">{cash(subtotal)}</span></div>
        {freeAt > 0 && <><p className="mt-2 text-sm">{subtotal >= freeAt ? 'You’ve unlocked free standard shipping' : `Add ${cash(freeAt - subtotal)} more for free standard shipping`}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Progress to free shipping" aria-valuemin={0} aria-valuemax={freeAt} aria-valuenow={Math.min(subtotal, freeAt)}><div className="h-full rounded-full bg-brand-ink transition-[width] duration-500 ease-out" style={{ width: `${Math.min(100, subtotal / freeAt * 100)}%` }} /></div></>}
      </div>
      <div className="grid gap-3">
        <Link href="/checkout" onClick={dismiss} className={`${primary} w-full`}>Checkout <Icon name="right" /></Link>
        <button type="button" className={`${outline} w-full`} onClick={() => setPanel('Shopping bag')}>View bag</button>
        <button type="button" className="min-h-11 text-sm underline underline-offset-4" onClick={dismiss}>Keep shopping</button>
      </div>
    </div>
  }
  // `page` lays the bag out for /cart (lines left, summary right on desktop); otherwise it is the single-column drawer.
  const bagView = (checkout = false, page = false) => {
    const rail = !checkout && might.length > 0 ? mightRail(page) : null
    const later = !checkout && <SavedLater showEmpty={lines.length > 0} items={laterLines} thumb={thumb} onMove={laterToBag} onRemove={removeLater} />
    const asideNote = setAside.length > 0 && <div role="status" className="mt-4 rounded-2xl border border-line bg-panel p-4 text-sm" style={plain}>{plural(setAside.length, 'piece')} in your bag {setAside.length === 1 ? 'is' : 'are'} not sold in {marketName}, so {setAside.length === 1 ? 'it is' : 'they are'} set aside. {setAside.length === 1 ? 'It comes' : 'They come'} back if you switch country. <button type="button" className="underline underline-offset-4" onClick={openPicker}>Change country</button></div>
    if (!lines.length) return <div><div className={page ? 'mx-auto max-w-xl' : ''}><EmptyState icon="bag" title="Your bag is empty" body="Pieces you add will wait here. Start with something from the latest edit." cta="Explore the shop" href="/shop" />{asideNote}{!checkout && laterLines.length === 0 && <RecentRow items={recentAll.slice(0, 6)} thumb={thumb} />}{later}</div>{rail}</div>
    const list = <BagLines lines={lines} thumb={thumb} setQty={setQty} onRemove={l => removeLine(l, products.find(p => p.slug === l.slug)?.name ?? 'Item')} onSave={saveLater} />
    const side = <>
      <div className="mt-5 rounded-2xl bg-panel p-4">{freeAt > 0 && <><p className="text-sm font-medium">{subtotal >= freeAt ? 'You’ve unlocked free standard shipping' : `Add ${cash(freeAt - subtotal)} more for free standard shipping`}</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Progress to free shipping" aria-valuemin={0} aria-valuemax={freeAt} aria-valuenow={Math.min(subtotal, freeAt)}><div className="h-full rounded-full bg-brand-ink transition-[width] duration-500 ease-out" style={{ width: `${freeAt > 0 ? Math.min(100, subtotal / freeAt * 100) : 100}%` }}/></div></>}<p className={`${freeAt > 0 ? 'mt-2 ' : ''}text-sm text-muted`}>{market === 'NG' ? <>Shipping calculated at checkout: {cash(settings.shippingLagos)} Lagos · {cash(settings.shippingNigeria)} rest of Nigeria.{freeAt > 0 && subtotal >= freeAt ? ' No shipping charge on this order.' : ''}</> : `Delivery to ${marketName} is quoted for each order.`}</p></div>
      {asideNote}
      {!checkout && <div className="mt-4 grid gap-3"><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={gift} onChange={e => setGift(e.target.checked)} className={checkClass}/> This order is a gift</label><label className="grid gap-1.5 text-sm font-medium">Order note<textarea rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder="Anything we should know? (optional)" className={textareaClass}/></label></div>}
      <OrderSummary subtotal={subtotal} count={count} settings={settings} />{!checkout && <Link className={`${primary} mt-5 w-full`} href="/checkout">Checkout <Icon name="right"/></Link>}</>
    return <div>
      {page ? <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start"><div className="lg:col-start-1">{list}</div><aside aria-label="Order summary" className="lg:sticky lg:top-28 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:rounded-3xl lg:border lg:border-line lg:p-6 [&>*:first-child]:mt-0">{side}</aside><div className="lg:col-start-1">{later}</div></div> : <>{list}{side}{later}</>}
      {rail}
    </div>
  }

  const section = (index: string, heading: string, sub?: string, center = false) => <div className={center ? 'text-center' : ''}><p className={`${kicker} text-muted`}>{index}</p><h1 className={`${title} mt-3`}>{heading}</h1>{sub && <p className={`mt-4 max-w-lg text-muted ${center ? 'mx-auto' : ''}`}>{sub}</p>}</div>

  return <div data-theme={dark ? 'dark' : 'light'} className="min-h-screen bg-paper pb-28 font-sans text-ink xl:pb-0">
    <div role="region" aria-label="Announcement" className="flex min-h-9 items-center justify-center bg-brand px-4 py-2 text-center text-xs font-semibold tracking-[.23em] text-[#faf7ee]">KNOWLEDGE IS POWER <span className="mx-3 text-[#c6ab83]">✦</span> EST. 2020</div>
    <header className="sticky top-0 z-30 border-b border-line/60 bg-paper/80 backdrop-blur-xl">
      {/* Phones: menu | logo | actions, with the logo centred in the space the two buttons leave (minmax(0,1fr) lets it shrink instead of pushing them out). */}
      <div className={`${pageWidth} grid min-h-(--header-h) grid-cols-[auto_minmax(0,1fr)_auto] items-center max-[380px]:px-3 sm:grid-cols-[1fr_auto_1fr] xl:grid-cols-[auto_1fr_auto]`}>
        <button aria-label="Open menu" className={`${iconClass} justify-self-start xl:hidden`} onClick={() => setPanel('Menu')}><Icon name="menu"/></button>
        <Link href="/" aria-label="Belluxe Studios home" className="flex min-h-11 min-w-0 items-center justify-self-center xl:justify-self-auto"><Wordmark /></Link>
        <nav aria-label="Main navigation" className="hidden items-center justify-center gap-6 xl:flex 2xl:gap-9">{nav.map(([name, href]) => <Link key={name} className="inline-flex min-h-11 items-center whitespace-nowrap text-sm font-medium hover:underline hover:underline-offset-4" onNavigate={() => syncCategory(href)} href={href}>{name}</Link>)}</nav>
        <div className="flex items-center justify-end">
          <button className={iconClass} aria-label="Search" onClick={() => { setSearch(''); setPanel('Search') }}><Icon name="search"/></button>
          <HeaderAccount iconClass={iconClass} />
          <Link href="/wishlist" aria-label="Wishlist" className={`${iconClass} max-xl:hidden`}><Icon name="heart"/></Link>
          <button className={`${iconClass} max-xl:hidden`} aria-label="Dark mode" aria-pressed={dark} onClick={() => setDark(!dark)}><Icon name={dark ? 'sun' : 'moon'}/></button>
          <MarketButton className="rounded-full px-2 hover:bg-current/5 max-xl:hidden" />
          <span className="group relative inline-flex">
            <button ref={bagButton} aria-label={`Shopping bag, ${plural(count, 'item')}`} className={`${iconClass} gap-1 transition-[transform,background-color,color] duration-200 ${popped ? 'animate-[bag-pop_.45s_ease-out]' : ''} ${drag ? 'rounded-full ring-2 ring-ink/40' : ''} ${dropAt === 'header' ? '!bg-brand !text-on-brand scale-110 !ring-ink' : ''}`} onClick={() => setPanel('Shopping bag')} onDragOver={e => { if (drag) { e.preventDefault(); setDropAt('header') } }} onDragLeave={() => setDropAt('')} onDrop={drop}><Icon name="bag"/><span className="text-sm">{count}</span></button>
            {/* Hover hint for mouse users: dragging is a pointer-only shortcut, so touch screens and keyboards keep the Add buttons. */}
            {canDrag && !drag && <span aria-hidden="true" className="pointer-events-none absolute right-0 top-full z-50 mt-2 hidden w-max max-w-[15.5rem] translate-y-1 rounded-2xl bg-ink px-4 py-3 text-left text-paper opacity-0 shadow-xl transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100 [@media(pointer:fine)]:block">
              <span className="absolute -top-1 right-4 size-2.5 rotate-45 bg-ink" />
              <span className="block font-display text-[11px] uppercase tracking-[.18em] text-[#c6ab83]">Your bag · {count}</span>
              <span className="mt-1 block text-sm font-medium leading-snug">Drag your desired item into the bag to add it.</span>
            </span>}
          </span>
        </div>
      </div>
    </header>

    <main id="main" tabIndex={-1} className="outline-none">
      {route === 'home' && <>
        <Hero products={available} dark={dark} />

        <section id="clothing-rail" className="overflow-x-clip border-y border-line bg-panel text-ink">
          <div className={`${pageWidth} pt-10 pb-8 sm:pt-14 sm:pb-12`}>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <SectionHead index="01" eyebrow="The Digital Showroom" title="The Clothing Rail"><p className="mt-3 max-w-md text-sm text-muted">Select a piece to take it down. Swipe or use the arrows to look along the rail.</p></SectionHead>
              {/* Always-visible bag target for mouse users, so the drag-and-drop shortcut can be discovered. */}
              <div onDragOver={e => { if (drag) { e.preventDefault(); setDropAt('zone') } }} onDragLeave={() => setDropAt('')} onDrop={drop} className={`hidden items-center gap-3 rounded-full border border-dashed py-2 pr-6 pl-3 transition-[transform,background-color,border-color,color] duration-200 [@media(pointer:fine)]:flex ${dropAt === 'zone' ? 'scale-105 border-brand bg-brand text-on-brand' : drag ? 'border-ink' : 'border-line'}`}>
                <span aria-hidden="true" className="w-9 shrink-0"><BagArt count={count} /></span>
                <span className="text-sm leading-snug"><span className="block font-medium">{dropAt === 'zone' ? 'Release to add' : 'Drag a piece into the bag'}</span><span className={`block text-xs ${dropAt === 'zone' ? 'text-paper/70' : 'text-muted'}`}>{dropAt === 'zone' ? 'Let go to drop it in' : 'Pick it up and drop it here'}</span></span>
              </div>
              <div className="flex gap-2"><button className={`${iconClass} rounded-full border border-line`} aria-label="Previous garments" onClick={() => rail.current?.scrollBy({ left: -Math.min(rail.current.clientWidth * .72, 340), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}><Icon name="left"/></button><button className={`${iconClass} rounded-full border border-line`} aria-label="Next garments" onClick={() => rail.current?.scrollBy({ left: Math.min(rail.current.clientWidth * .72, 340), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}><Icon name="right"/></button></div>
            </div>
            <div className="relative mt-5 h-px bg-line" aria-hidden="true"><span className="absolute top-1/2 h-[3px] -translate-y-1/2 bg-brand-ink transition-[left] duration-150" style={{ width: '18%', left: `${prog * 82}%` }}/></div>
            <div ref={rail} onScroll={e => { const t = e.currentTarget; setProg(t.scrollLeft / Math.max(1, t.scrollWidth - t.clientWidth)) }} className={`rail-strip ${fadeX} -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-5 overflow-x-auto px-5 pt-5 pb-4 sm:mx-0 sm:scroll-px-0 sm:px-0`}><div className="relative flex w-max min-w-full gap-5 pt-4">{railItems.map(({ item, variant }, i) => card(item, variant, i))}{!railItems.length && <p className="py-8 text-muted">The rail is being prepared. Check back for the next edit.</p>}</div></div>
          </div>
        </section>

        <section aria-label="New arrivals" className={`${pageWidth} py-12 sm:py-20`}><div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8"><SectionHead index="02" eyebrow="The latest edit" title="New Arrivals" /><Link href="/shop?category=New+Arrivals" className={outline}>View all arrivals <Icon name="right"/></Link></div><div className={`grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 ${fresh.length >= 4 ? 'lg:flex lg:gap-5' : fresh.length === 3 ? 'lg:mx-auto lg:flex lg:max-w-5xl lg:gap-5' : fresh.length === 2 ? 'mx-auto max-w-3xl' : 'mx-auto max-w-sm !grid-cols-1'}`}>{fresh.map(p => fresh.length >= 3
          // Large screens: the hovered (or keyboard-focused) piece widens and its neighbours make room. The picture box keeps a fixed height so the row never jumps; the photo just re-crops.
          ? <div key={p.slug} className="min-w-0 lg:flex-1 lg:transition-[flex-grow] lg:duration-700 lg:ease-[cubic-bezier(.22,.8,.24,1)] lg:hover:grow-[1.8] lg:has-[:focus-visible]:grow-[1.8] motion-reduce:lg:transition-none lg:[&_.cutout]:aspect-auto lg:[&_.cutout]:h-[min(30vw,470px)]">{card(p)}</div>
          : card(p))}</div>{!fresh.length && <p className="text-muted">Explore the current pieces in the shop.</p>}</section>
        {recentAll.length > 0 && <div className={`${pageWidth} pt-4`}><RecentRow items={recentAll} thumb={thumb} /></div>}
        <BrandGallery id="gallery" instagramUrl={settings.instagramUrl} tone="soft" index="03" />
        <BrandVideo url={settings.homeVideoUrl || DEFAULT_HOME_VIDEO} />
        <JournalBanner campaign={campaign} />
        <TrustStrip />
      </>}

      {item && <div className={`${pageWidth} py-8 sm:py-16`}><Link className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm" href={item.availability === 'archive' ? '/archive' : '/shop'}><Icon name="left"/> Back to {item.availability === 'archive' ? 'archive' : 'shop'}</Link><ProductDetail selection={{ item, variant: 0 }} add={add} wishlist={wish} saved={saved.includes(item.slug)} related={relevant(item)} open={open} settings={settings} full/>{recentItems.length > 0 && <div className="mt-12 border-t border-line pt-6"><p className={kicker}>Recently viewed</p><div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">{recentItems.map(r => card(r))}</div></div>}</div>}

      {notSoldHere && rawItem && <section className={`${pageWidth} py-16 sm:py-24`}><div className="mx-auto max-w-lg text-center"><p className={`${kicker} text-muted`}>{rawItem.availability === 'archive' ? 'The archive' : 'The showroom'}</p><h1 className={`${title} mt-3`}>{productTitle(rawItem)}</h1><p className="mt-4 text-muted">This piece is not sold in {marketName} yet. Pieces in the shop are priced for each country, and this one has no price here.</p><div className="mt-6 flex flex-wrap justify-center gap-3"><Link className={primary} href="/shop">Browse what is available</Link>{<button type="button" className={outline} onClick={openPicker}>Change country</button>}</div></div></section>}
      {!rawItem && (route === 'shop' || route === 'archive' || edit) && <section className={`${pageWidth} py-6 sm:py-16`}>
        {edit?.image && <div className="relative mb-6 min-h-56 overflow-hidden sm:mb-10 sm:min-h-100"><Picture photo={edit.image} cover /></div>}
        <header className="max-w-2xl"><p className={`${kicker} text-muted`}>{edit?.eyebrow ?? 'The Belluxe showroom'}</p><h1 className={`${heading} mt-2 break-words sm:mt-3`}>{edit?.title ?? (route === 'archive' ? 'The Archive' : 'Shop the collection')}</h1><p className="mt-3 text-base leading-relaxed text-muted sm:mt-4 sm:text-lg">{edit?.description ?? (route === 'archive' ? 'Past pieces from Belluxe Studios. These items are no longer available.' : 'Explore the current Belluxe Studios edit. Prices are in Nigerian naira (₦).')}</p></header>
        <div className={`${fadeX} -mx-5 mt-4 flex items-center gap-2 overflow-x-auto px-5 pb-3 sm:mx-0 sm:mt-8 sm:flex-wrap sm:border-b sm:border-line sm:px-0 sm:pb-4`}>
          {categoryChips.map(c => <button key={c} aria-pressed={c === category} onClick={() => setCategory(c)} className={`${button} shrink-0 !min-h-10 px-4 text-xs sm:!min-h-12 sm:px-3 sm:text-sm ${c === category ? 'bg-brand text-on-brand' : 'border border-line hover:bg-panel'}`}>{c}</button>)}
          <Link href={route === 'archive' ? '/shop' : '/archive'} className={`${outline} hidden px-3 sm:inline-flex`}>{route === 'archive' ? 'The shop' : 'Archive'}</Link>
        </div>
        <div className="sticky top-(--header-h) z-20 -mx-5 mb-3 flex items-center justify-between gap-2 border-b border-line/60 bg-paper/90 px-5 py-2 backdrop-blur-xl sm:static sm:mx-0 sm:mb-6 sm:flex-wrap sm:gap-3 sm:border-0 sm:bg-transparent sm:px-0 sm:py-4 sm:backdrop-blur-none"><p aria-live="polite" className="shrink-0 whitespace-nowrap text-xs text-muted max-[359px]:sr-only min-[360px]:text-[13px] sm:text-sm">{plural(results.length, 'product')}</p><div className="flex items-center gap-2"><button className={`${outline} !min-h-11 px-3 text-sm min-[360px]:px-3.5`} onClick={() => setPanel('Filters')}><Icon name="sliders"/> Filters{activeFilters ? ` · ${activeFilters}` : ''}</button><SelectControl pill label="Sort products" value={sort} onChange={e => setSort(e.target.value)} className="w-[5.75rem] min-[360px]:w-28 sm:w-44">{['Featured', 'Newest First', 'Oldest First', 'Price: Low to High', 'Price: High to Low', 'A–Z', 'Z–A'].map(s => <option key={s}>{s}</option>)}</SelectControl></div></div>
        <div className={`${fadeX} -mx-5 mb-4 flex gap-2 overflow-x-auto px-5 empty:hidden sm:mx-0 sm:mb-5 sm:flex-wrap sm:px-0`}>{[[category !== 'All Products' ? category : '', () => setCategory('All Products')], [shopQuery ? `Search: ${shopQuery}` : '', clearQuery], [color, () => setColor('')], [sizeFilter, () => setSizeFilter('')], [collection ? edits.find(e => e.slug === collection)?.title : '', () => setCollection('')], [price ? `Up to ${cash(Number(price))}` : '', () => setPrice('')], [sale ? 'On sale' : '', () => setSale(false)], [status !== (route === 'archive' ? 'archive' : 'available') ? status : '', () => setStatus(route === 'archive' ? 'archive' : 'available')]].map(([label, action]) => label ? <button key={String(label)} className="min-h-9 shrink-0 rounded-full border border-line px-3 text-xs sm:min-h-11 sm:px-4 sm:text-sm" onClick={action as () => void}> {String(label)} ×</button> : null)}</div>
        <h2 className="sr-only">Products</h2>
        {results.length ? <div className={`grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-8 lg:gap-x-7 ${results.length <= 2 ? 'mx-auto md:max-w-3xl' : 'md:grid-cols-3'}`}>{results.map(p => card(p))}</div> : <div className="rounded-2xl border border-line p-8"><p>No products match these filters.</p><button className={`${outline} mt-4`} onClick={clear}>Clear all filters</button></div>}
        <RecentRow items={recentAll.slice(0, 8)} thumb={thumb} />
      </section>}

      {(route === 'collections' && !edit) && <section className={`${pageWidth} py-8 sm:py-16`}>{section('Belluxe Studios / Editorial', 'Collections', 'Campaigns and curated selections from the studio.')}<div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-9 sm:mt-10 md:grid-cols-2 md:gap-x-7 md:gap-y-12">{edits.map(e => { const n = available.filter(p => p.collection === e.slug).length, retired = products.filter(p => p.collection === e.slug && p.availability === 'archive').length
        return <Link key={e.slug} href={`/collections/${e.slug}`} className="group block rounded-3xl"><div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-panel"><Picture photo={e.image} cover zoom /></div><div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-5"><div className="min-w-0"><h2 className="break-words font-editorial text-2xl leading-tight sm:text-3xl">{e.title}</h2>{e.description && <p className="mt-2 text-base leading-relaxed text-muted">{e.description}</p>}<p className="mt-2.5 text-sm font-medium text-muted">{n ? `${plural(n, 'piece')} available` : retired ? `${plural(retired, 'archived piece')}` : 'Coming soon'}</p></div><span className={`${primary} w-full shrink-0 group-hover:opacity-85 sm:w-auto`}>{n ? 'Shop the collection' : 'View'} <Icon name="right"/></span></div></Link> })}</div></section>}

      {route === 'about' && <><section className={`${pageWidth} py-10 sm:py-20`}><div className="grid items-center gap-10 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-16"><div>{section('Belluxe — Est. 2020', 'Knowledge Is Power.', 'Belluxe Studios is a digital showroom. Explore a collection rooted in contemporary streetwear and the belief that knowledge is power.')}<Link className={`${primary} mt-6`} href="/shop">Explore the collection <Icon name="right"/></Link></div><figure className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-3xl bg-panel md:mx-0 md:max-w-md md:justify-self-end"><Image src="/brand/gallery-3.jpg" alt="A man and a woman in Belluxe striped rugby tops with two white horses and green hills behind them." fill priority sizes="(max-width:768px) 90vw, 36vw" className="object-cover" style={{ objectPosition: '50% 62%' }} /></figure></div></section><AboutStory /><BrandGallery id="about-gallery" instagramUrl={settings.instagramUrl}eyebrow="Belluxe Studios" title="Wearable, on location" text="The striped rugby polos, photographed outdoors with a few white horses. Est. 2020." cta={false} /><JournalBanner campaign={campaign} /></>}
      {route === 'lookbook' && <Lookbook looks={looks} products={products} add={add} sample={sampleMode} />}
      {route === 'reviews' && <ReviewsPage products={products} add={add} sample={sampleMode} />}
      {route === 'size-guide' && <SizeGuide />}
      {route === 'shipping-returns' && <ShippingReturns settings={settings} />}

      {route === 'wishlist' && (() => { const wished = products.filter(p => saved.includes(p.slug)); return <section className={`${pageWidth} py-8 sm:py-14`}>{section('Your edit', 'Wishlist', wished.length ? `${plural(wished.length, 'piece')} saved on this browser.` : undefined, !wished.length)}{ready && <WishlistView items={wished} thumb={thumb} onRemove={wish} onMove={wishToBag} />}<div className={wished.length ? '' : 'mx-auto max-w-xl'}><RecentRow items={recentAll.filter(r => !saved.includes(r.slug)).slice(0, 6)} thumb={thumb} /></div></section> })()}
      {route === 'cart' && <section className={`${pageWidth} py-8 sm:py-14`}><PaymentBanner />{section('The Belluxe showroom', 'Shopping bag', 'Your bag is saved in this browser.', ready && !lines.length)}<div className="mt-6">{ready && bagView(false, true)}</div></section>}
      {/* Server-rendered pages (login, account, checkout, order confirmation) arrive as children and share the bag through context. */}
      {children && <BagProvider value={{ ready, lines, count, subtotal, gift, note, clear: () => { setBag([]); setGift(false); setNote('') }, settings }}>{children}</BagProvider>}
            {route === 'faq' && <Faq settings={settings} />}
      {route === 'contact' && <ContactForm settings={settings} />}
          </main>

    {/* The sign-up block is for browsing pages; transactional and utility screens stay focused. */}
    {!['checkout', 'order-confirmation', 'login', 'signup', 'forgot-password', 'account', 'cart', 'wishlist', 'not-found', 'track-order'].includes(route) && <Newsletter percent={settings.newsletterDiscountPercent} />}

    <StoreFooter settings={settings} />

    {(route === 'home' || ((route === 'shop' || route === 'archive') && !item)) && <CursorFollower />}
    <nav aria-label="Quick navigation" className={`${route === 'checkout' ? 'hidden ' : ''}fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-full border border-line/60 bg-paper/85 px-2 py-1.5 shadow-lg backdrop-blur-xl xl:hidden`}>{([['Home', '/', 'home', route === 'home'], ['Shop', '/shop', 'shirt', ['shop', 'archive', 'collections'].includes(route)], ['Wishlist', '/wishlist', 'heart', route === 'wishlist'], ['Account', '/account', 'user', ['account', 'login', 'signup', 'forgot-password'].includes(route)]] as [string, string, Glyph, boolean][]).map(([n, h, g, on]) => <Link key={n} href={h} aria-current={on ? 'page' : undefined} className={`flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium ${on ? 'bg-brand text-on-brand' : 'text-muted'}`}><Icon name={g} fill={on && g === 'heart'} />{n}</Link>)}</nav>
    {/* The floating bag only appears where pieces are browsed (home and the shop list). Everywhere else the header bag button is enough; the add-to-bag animation falls back to it when this is absent. */}
    {(route === 'home' || (route === 'shop' && !item)) && <button ref={dock} onClick={() => setPanel('Shopping bag')} onDragOver={e => { if (drag) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={drop} aria-label={`Open shopping bag, ${plural(count, 'item')}`} className={`${popped ? 'animate-[bag-pop_.45s_ease-out] ' : ''}fixed right-4 bottom-28 z-40 w-[72px] transition-[transform,opacity] duration-200 hover:-translate-y-1 sm:w-[84px] xl:right-6 xl:bottom-6 ${over ? 'scale-125' : drag ? 'scale-110' : ''}`}>{drag && <span className="absolute -top-9 right-0 whitespace-nowrap bg-brand px-3 py-1.5 text-xs font-semibold text-on-brand">{over ? 'Release to add' : 'Drop in the bag'}</span>}<BagArt count={count} /></button>}

    {panel && <Drawer title={panel} close={dismiss} sheet={panel === 'Quick view' || panel === 'Filters' || panel === 'Added to bag'} dark={dark}>
      {panel === 'Menu' && <nav aria-label="Mobile navigation" className="flex flex-col">{nav.map(([name, href]) => <Link key={href} className="flex min-h-12 text-sm items-center justify-between border-b border-line" onNavigate={() => { syncCategory(href); dismiss() }} href={href}>{name}<Icon name="right"/></Link>)}<MenuAccount onNavigate={dismiss} /><div className="mt-5 empty:hidden"><MarketRow /></div><button className={`${outline} mt-3`} aria-pressed={dark} onClick={() => setDark(!dark)}><Icon name={dark ? 'sun' : 'moon'}/>{dark ? 'Light mode' : 'Dark mode'}</button></nav>}
      {panel === 'Search' && <SearchPanel products={products} thumb={p => <Picture photo={images(p)[0]} />} onOpen={p => { open(p); if (matchMedia('(min-width: 1024px)').matches) setPanel('') }} onSeeAll={seeAll} onGo={href => { syncCategory(href); setShopQuery(''); setPanel(''); router.push(href) }} />}
      {panel === 'Shopping bag' && bagView()}
      {panel === 'Added to bag' && miniView()}
      {panel === 'Quick view' && selected && <ProductDetail key={`${selected.item.slug}-${selected.variant}`} selection={selected} add={add} wishlist={wish} saved={saved.includes(selected.item.slug)} related={relevant(selected.item)} open={open} settings={settings}/>}
      {panel === 'Filters' && <div className="grid gap-7">
        {route !== 'archive' && <div><p className={kicker}>Availability</p><div role="group" aria-label="Availability" className="mt-3 inline-flex rounded-full bg-panel p-1">{[['available', 'The shop'], ['archive', 'Archive']].map(([v, n]) => <button key={v} aria-pressed={status === v} onClick={() => setStatus(v)} className={`min-h-10 rounded-full px-5 text-sm font-medium transition-colors ${status === v ? 'bg-brand text-on-brand' : 'text-muted'}`}>{n}</button>)}</div></div>}
        <div><p className={kicker}>Collection</p><div className="mt-3 flex flex-wrap gap-2"><button aria-pressed={!collection} className={chip(!collection)} onClick={() => setCollection('')}>All<span className="ml-1.5 text-xs opacity-70">{optionCount({ collection: '' })}</span></button>{edits.map(x => <button key={x.slug} aria-pressed={collection === x.slug} disabled={collection !== x.slug && optionCount({ collection: x.slug }) === 0} className={`${chip(collection === x.slug)} disabled:opacity-40`} onClick={() => setCollection(collection === x.slug ? '' : x.slug)}>{x.title}<span className="ml-1.5 text-xs opacity-70">{optionCount({ collection: x.slug })}</span></button>)}</div></div>
        {[...new Set(base.flatMap(p => p.variants.flatMap(v => v.sizes)))].length > 0 && <div><p className={kicker}>Size</p><div className="mt-3 flex flex-wrap gap-2">{[...new Set(base.flatMap(p => p.variants.flatMap(v => v.sizes)))].map(z => <button key={z} aria-pressed={sizeFilter === z} disabled={sizeFilter !== z && optionCount({ size: z }) === 0} className={`${chip(sizeFilter === z)} min-w-12 px-3 disabled:opacity-40`} onClick={() => setSizeFilter(sizeFilter === z ? '' : z)}>{z}<span className="ml-1.5 text-xs opacity-70">{optionCount({ size: z })}</span></button>)}</div></div>}
        {([...new Set(base.flatMap(p => p.variants.map(v => v.color).filter(Boolean)))] as string[]).length > 0 && <div><p className={kicker}>Colourway</p><div className="mt-3 flex flex-wrap gap-2">{([...new Set(base.flatMap(p => p.variants.map(v => v.color).filter(Boolean)))] as string[]).map(c => <button key={c} aria-pressed={color === c} disabled={color !== c && optionCount({ color: c }) === 0} className={`${chip(color === c)} disabled:opacity-40`} onClick={() => setColor(color === c ? '' : c)}>{c}<span className="ml-1.5 text-xs opacity-70">{optionCount({ color: c })}</span></button>)}</div></div>}
        <div><div className="flex items-baseline justify-between"><p className={kicker}>Price</p><p className="text-sm font-medium">{price ? `Up to ${cash(Number(price))}` : 'Any price'}</p></div><input aria-label="Maximum price" type="range" min={priceStep} max={priceTop} step={priceStep} value={price || priceTop} onChange={e => setPrice(Number(e.target.value) >= priceTop ? '' : e.target.value)} className="mt-4 w-full accent-[var(--ink)]"/></div>
        {route !== 'archive' && <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium">Sale items only<button type="button" role="switch" aria-checked={sale} onClick={() => setSale(!sale)} className={`relative h-7 w-12 rounded-full transition-colors ${sale ? 'bg-ink' : 'bg-line'}`}><span className={`absolute top-1 left-1 size-5 rounded-full bg-paper transition-transform ${sale ? 'translate-x-5' : ''}`}/></button></label>}
        <div className="sticky bottom-0 -mx-5 flex gap-3 border-t border-line bg-paper px-5 pt-4 pb-1 sm:-mx-7 sm:px-7"><button onClick={clear} className={`${outline} flex-1`}>Clear all</button><button onClick={dismiss} disabled={results.length === 0} aria-live="polite" className={`${primary} flex-[2] disabled:cursor-not-allowed disabled:opacity-50`}>{results.length === 0 ? 'No pieces match' : `View ${results.length} ${results.length === 1 ? 'piece' : 'pieces'}`}</button></div>
      </div>}
    </Drawer>}
  </div>
}
