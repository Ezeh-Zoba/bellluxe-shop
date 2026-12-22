'use client'

// SAMPLE reviews: placeholder content so the page has a real layout.
// `photos` holds URLs of real customer-uploaded photos. The sample reviews have none, so the
// "Customer photos" strip and photo attachments stay hidden until real uploads exist (never
// fake them with product shots). Replace with real reviews once a backend is connected.
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { money } from '@/components/money'
import { isSoldOut } from '@/components/stock'
import type { Item } from '@/lib/store-data'

type AddFn = (p: Item, variant: number, size: string, qty: number, from?: DOMRect) => void
type Review = { id: number; name: string; slug: string; stars: number; title: string; text: string; date: string; verified: boolean; photos: string[]; bought: string; fit: string; helpful: number }

const reviews: Review[] = [
  { id: 1, name: 'Amara O.', slug: 'belluxe-studios', stars: 5, title: 'The print is unreal', text: 'The graphic looks even better in person. Heavy cotton, sits nicely oversized and the colours haven’t faded after several washes.', date: 'Dec 18, 2026', verified: true, photos: [], bought: 'M', fit: 'Runs true to size', helpful: 14 },
  { id: 2, name: 'Jordan K.', slug: 'blx-stripe-rugby-polo', stars: 5, title: 'Instant favourite', text: 'The stripes are bold without being loud. The collar holds its shape and the fit is relaxed exactly as described.', date: 'Dec 16, 2026', verified: true, photos: [], bought: 'L', fit: 'Relaxed fit', helpful: 9 },
  { id: 3, name: 'Tomi A.', slug: 'snapback-hat', stars: 4, title: 'Great quality cap', text: 'Embroidery is clean and the red is rich. Runs a touch snug on a bigger head, but the strap helps.', date: 'Dec 12, 2026', verified: true, photos: [], bought: 'One size', fit: 'Slightly snug', helpful: 6 },
  { id: 4, name: 'Chris M.', slug: 'lightweight-cotton-bucket-hat', stars: 5, title: 'Perfect for summer', text: 'Light, breathable and it packs flat. I’ve worn it nearly every day.', date: 'Dec 9, 2026', verified: false, photos: [], bought: 'One size', fit: 'Comfortable', helpful: 3 },
  { id: 5, name: 'Dayo B.', slug: 'belluxe-studios-2', stars: 5, title: 'Worth every dollar', text: 'Packaging felt premium and shipping was quick. The edition 02 graphic is even sharper in daylight. Already eyeing the next drop.', date: 'Dec 4, 2026', verified: true, photos: [], bought: 'L', fit: 'Runs true to size', helpful: 11 },
  { id: 6, name: 'Sam R.', slug: 'blx-stripe-rugby-polo', stars: 4, title: 'Thick and well made', text: 'Heavier than I expected, in a good way. I sized down for a slimmer fit and it worked.', date: 'Nov 29, 2026', verified: true, photos: [], bought: 'M', fit: 'Runs large', helpful: 5 },
  { id: 7, name: 'Kemi A.', slug: 'belluxe-studios', stars: 5, title: 'Gifted it, he loved it', text: 'Bought this for my brother’s birthday. The box and fold made it feel like a proper gift.', date: 'Nov 22, 2026', verified: true, photos: [], bought: 'XL', fit: 'Runs true to size', helpful: 4 },
  { id: 8, name: 'Leo P.', slug: 'snapback-hat', stars: 3, title: 'Nice, but the brim is stiff', text: 'Looks great and the colour is spot on. The brim needed a few wears to soften up.', date: 'Nov 15, 2026', verified: false, photos: [], bought: 'One size', fit: 'Slightly snug', helpful: 2 },
]

const plain = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
const cash = money // whole naira
const kicker = 'font-display text-xs font-medium uppercase tracking-[.18em] text-muted'
const sizesOf = (p: Item) => p.variants[0]?.sizes ?? []
const sellable = (p: Item) => !isSoldOut(p)
const star = 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z'

/** Rating stars; `n` may be fractional (4.5 draws four and a half stars). */
function Stars({ n, size = 16 }: { n: number; size?: number }) {
  const uid = useId().replace(/:/g, '')
  const label = Number.isInteger(n) ? `${n}` : n.toFixed(1)
  return <span role="img" aria-label={`${label} out of 5 stars`} className="inline-flex gap-0.5">{[1, 2, 3, 4, 5].map(i => {
    const f = Math.max(0, Math.min(1, n - (i - 1)))
    return <svg key={i} aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} strokeLinejoin="round">
      <defs><clipPath id={`${uid}-${i}`}><rect x="0" y="0" width={24 * f} height="24" /></clipPath></defs>
      {f > 0 && <path d={star} fill="#d1242a" clipPath={`url(#${uid}-${i})`} />}
      <path d={star} fill="none" stroke="#d1242a" strokeWidth="1.5" />
    </svg>
  })}</span>
}

const titleOf = (p: Item) => (p.reference ? `${p.name} · ${p.reference}` : p.name)

/* ---------- viewer: big photo + review + shop panel ---------- */
function Viewer({ review, product, start, add, onClose }: { review: Review; product: Item; start: number; add: AddFn; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const urls = [...review.photos.map(url => ({ url, alt: `Photo from ${review.name}` })), ...product.photos]
  const gallery = urls.filter((u, i) => urls.findIndex(x => x.url === u.url) === i)
  const [i, setI] = useState(Math.min(start, gallery.length - 1))
  const [size, setSize] = useState('')
  const [added, setAdded] = useState(false)
  const sizes = sizesOf(product)
  const ok = sellable(product)
  const photoCount = review.photos.length

  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') setI(x => (x + 1) % gallery.length); if (e.key === 'ArrowLeft') setI(x => (x - 1 + gallery.length) % gallery.length) }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [gallery.length])

  const go = (d: number) => setI(x => (x + d + gallery.length) % gallery.length)
  const doAdd = () => { add(product, 0, size, 1, stage.current?.getBoundingClientRect()); setAdded(true); setTimeout(() => setAdded(false), 2400) }
  const photo = gallery[i]

  return <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose() }} aria-label={`Review by ${review.name}`}
    className="m-auto max-h-[94dvh] w-[min(100vw-1rem,1040px)] overflow-y-auto overflow-x-hidden rounded-[1.75rem] border border-line bg-paper p-0 text-ink backdrop:bg-black/70">
    <div className="grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="relative bg-[#e6e3db] p-2 md:p-3">
        <div ref={stage} className="cutout relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#eeece6] md:aspect-[4/5]">
          {photo && <Image key={photo.url} src={photo.url} alt={photo.alt || product.name} fill sizes="(max-width:768px) 100vw, 560px" className="object-contain p-4" priority />}
          {gallery.length > 1 && <>
            <button onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-paper/90 text-ink shadow hover:bg-paper">‹</button>
            <button onClick={() => go(1)} aria-label="Next photo" className="absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-paper/90 text-ink shadow hover:bg-paper">›</button></>}
          <span className="absolute left-3 top-3 rounded-full bg-ink/85 px-3 py-1 text-xs text-paper" style={plain}>{i < photoCount ? 'Customer photo' : 'Product'}</span>
        </div>
        {gallery.length > 1 && <div className="mt-2 flex justify-center gap-2" role="tablist" aria-label="Photos">{gallery.map((g, n) => <button key={g.url + n} role="tab" aria-selected={i === n} aria-label={`Photo ${n + 1}`} onClick={() => setI(n)} className={`cutout relative size-14 overflow-hidden rounded-xl bg-[#eeece6] ring-2 transition ${i === n ? 'ring-ink' : 'ring-transparent opacity-70 hover:opacity-100'}`}><Image src={g.url} alt="" fill sizes="56px" className="object-contain p-1" /></button>)}</div>}
      </div>

      <div className="flex min-w-0 flex-col p-5 sm:p-7">
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full bg-paper/90 text-xl text-ink shadow hover:bg-paper md:bg-transparent md:shadow-none">×</button>
        <div className="flex items-center gap-3"><Stars n={review.stars} size={18} /><span className="text-sm text-muted" style={plain}>{review.date}</span></div>
        <h2 className="mt-3 pr-10 font-editorial text-2xl sm:text-3xl">{review.title}</h2>
        <p className="mt-3 leading-relaxed text-muted">{review.text}</p>
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm" style={plain}><span className="font-semibold">{review.name}</span>{review.verified && <span className="rounded-full bg-panel px-2.5 py-0.5 text-xs">Verified buyer</span>}<span className="text-muted">Bought {review.bought} · {review.fit}</span></p>

        <div className="mt-6 rounded-2xl border border-line p-4">
          <div className="flex items-center gap-3"><span className="cutout relative size-16 shrink-0 overflow-hidden rounded-xl bg-[#eeece6]">{product.photos[0] && <Image src={product.photos[0].url} alt="" fill sizes="64px" className="object-contain p-1" />}</span>
            <div className="min-w-0 flex-1"><p className="line-clamp-2 font-semibold leading-snug" style={plain}>{product.name}</p><p className="text-sm text-muted" style={plain}>{product.reference ? `${product.reference} · ` : ''}{ok ? cash(product.price) : 'Sold out'}{ok && sizes.length === 0 ? ' · One size' : ''}</p></div>
            <Link href={`/shop/${product.slug}`} className="shrink-0 text-sm underline underline-offset-4" style={plain}>Details</Link></div>
          {ok && sizes.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Choose a size">{sizes.map(s => <button key={s} aria-pressed={size === s} onClick={() => setSize(s)} className={`min-h-10 min-w-11 rounded-full border px-3 text-sm transition-colors ${size === s ? 'border-ink bg-ink text-paper' : 'border-line hover:bg-panel'}`} style={plain}>{s}</button>)}</div>}
          <button disabled={!ok || (sizes.length > 0 && !size) || added} onClick={doAdd} className="font-display mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-ink px-5 text-sm uppercase text-paper transition-all hover:opacity-85 active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-50">
            {!ok ? 'Sold out' : added ? '✓ Added to bag' : sizes.length > 0 && !size ? 'Choose a size' : `Add to bag · ${cash(product.price)}`}</button>
        </div>
      </div>
    </div>
  </dialog>
}

/* ---------- page ---------- */
/** `sample` shows the "sample reviews" note; the owner of the page should pass it only in mock mode. */
export default function ReviewsPage({ products, add, sample = false }: { products: Item[]; add: AddFn; sample?: boolean }) {
  const [product, setProduct] = useState('All')
  const [stars, setStars] = useState(0)
  const [withPhotos, setWithPhotos] = useState(false)
  const [sort, setSort] = useState<'new' | 'high' | 'low' | 'helpful'>('new')
  const [liked, setLiked] = useState<Record<number, boolean>>({})
  const [viewer, setViewer] = useState<{ id: number; start: number } | null>(null)
  const bySlug = (s: string) => products.find(p => p.slug === s) as Item
  const slugs = useMemo(() => [...new Set(reviews.map(r => r.slug))], [])

  const forProduct = reviews.filter(r => product === 'All' || r.slug === product)
  const shown = forProduct.filter(r => (!stars || r.stars === stars) && (!withPhotos || r.photos.length > 0)).sort((a, b) => sort === 'high' ? b.stars - a.stars : sort === 'low' ? a.stars - b.stars : sort === 'helpful' ? b.helpful - a.helpful : new Date(b.date).getTime() - new Date(a.date).getTime())
  const avg = forProduct.reduce((n, r) => n + r.stars, 0) / Math.max(forProduct.length, 1)
  const dist = [5, 4, 3, 2, 1].map(s => ({ s, n: forProduct.filter(r => r.stars === s).length }))
  const strip = forProduct.flatMap(r => r.photos.map((url, i) => ({ r, i, url })))
  const anyPhotos = reviews.some(r => r.photos.length > 0)
  const filtered = product !== 'All' || stars > 0 || withPhotos
  const chip = (on: boolean) => `inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${on ? 'border-ink bg-ink text-paper' : 'border-line hover:bg-panel'}`
  const cur = viewer ? reviews.find(r => r.id === viewer.id) : null

  return <section className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-9 sm:py-16">
    <p className={kicker}>What customers say</p>
    <h1 className="mt-3 font-editorial text-4xl leading-[1.05] sm:text-6xl">Reviews</h1>
    <p className="mt-3 max-w-xl text-muted">Fits and finishes from people who wear Belluxe. Open a review to see the piece and shop it.</p>

    {/* summary */}
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 rounded-3xl border border-line bg-paper p-5 sm:p-8 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center md:gap-12">
      <div><p className="font-editorial text-6xl leading-none">{avg.toFixed(1)}</p><div className="mt-2"><Stars n={avg} size={20} /></div><p className="mt-2 text-sm text-muted" style={plain}>{forProduct.length} review{forProduct.length === 1 ? '' : 's'}{product !== 'All' && bySlug(product) ? ` · ${titleOf(bySlug(product))}` : ''}</p></div>
      <ul className="grid gap-1" aria-label="Filter by rating">{dist.map(d => <li key={d.s}><button onClick={() => setStars(stars === d.s ? 0 : d.s)} aria-pressed={stars === d.s} disabled={d.n === 0} className={`flex min-h-9 w-full items-center gap-3 rounded-lg px-2 text-sm transition-colors enabled:hover:bg-panel disabled:opacity-40 ${stars === d.s ? 'bg-panel' : ''}`} style={plain}><span className="w-10 shrink-0 text-left">{d.s} star</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-[#d1242a]" style={{ width: `${(d.n / Math.max(forProduct.length, 1)) * 100}%` }} /></span><span className="w-6 text-right text-muted">{d.n}</span></button></li>)}</ul>
      <a href="#write-review" className="font-display inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-6 text-sm uppercase text-paper hover:opacity-85">Write a review</a>
    </div>

    {/* customer photos */}
    {strip.length > 0 && <div className="mt-8"><h2 className="mb-3 font-editorial text-2xl">Customer photos</h2>
      <ul className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">{strip.map(({ r, i, url }) => bySlug(r.slug) && <li key={`${r.id}-${i}`} className="shrink-0 snap-start"><button onClick={() => setViewer({ id: r.id, start: i })} aria-label={`Open photo from ${r.name}`} className="relative block size-28 overflow-hidden rounded-2xl bg-panel transition-transform hover:scale-[1.03] sm:size-36"><Image src={url} alt="" fill sizes="144px" className="object-cover" /></button></li>)}</ul></div>}

    {/* filters */}
    <div className="mt-8 grid gap-3">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Filter reviews by product">
        <button aria-pressed={product === 'All'} className={chip(product === 'All')} onClick={() => setProduct('All')} style={plain}>All products</button>
        {slugs.map(s => { const p = bySlug(s); return p && <button key={s} aria-pressed={product === s} className={chip(product === s)} onClick={() => setProduct(product === s ? 'All' : s)} style={plain}>{p.photos[0] && <span className="cutout relative size-6 shrink-0 overflow-hidden rounded-full bg-[#eeece6]"><Image src={p.photos[0].url} alt="" fill sizes="24px" className="object-contain" /></span>}<span>{p.name}{p.reference && <span className="opacity-75"> · {p.reference}</span>}</span></button> })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {anyPhotos && <button role="switch" aria-checked={withPhotos} onClick={() => setWithPhotos(!withPhotos)} className={chip(withPhotos)} style={plain}>With photos</button>}
        <label className="ml-auto flex items-center gap-2 text-sm text-muted" style={plain}>Sort<select value={sort} onChange={e => setSort(e.target.value as typeof sort)} className="min-h-10 rounded-full border border-line bg-paper px-3 text-ink"><option value="new">Newest</option><option value="helpful">Most helpful</option><option value="high">Highest rated</option><option value="low">Lowest rated</option></select></label>
      </div>
      <p className="text-sm text-muted" style={plain} aria-live="polite">{shown.length} review{shown.length === 1 ? '' : 's'}{filtered && <> · <button className="underline underline-offset-4" onClick={() => { setProduct('All'); setStars(0); setWithPhotos(false) }}>Clear filters</button></>}</p>
    </div>

    {/* list */}
    {/* masonry-style columns so short text-only cards do not stretch to match their neighbour */}
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 md:block md:columns-2 md:gap-4">
      {shown.length === 0 && <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted md:[column-span:all]">No reviews match these filters.</p>}
      {shown.map(r => { const p = bySlug(r.slug); if (!p) return null; return <article key={r.id} className="flex min-w-0 flex-col rounded-3xl border border-line bg-paper p-5 sm:p-6 md:mb-4 md:break-inside-avoid">
        <div className="flex items-center justify-between gap-3"><Stars n={r.stars} /><time className="text-sm text-muted" style={plain}>{r.date}</time></div>
        <h2 className="mt-3 font-display text-lg uppercase">{r.title}</h2>
        <p className="mt-2 leading-relaxed text-muted">{r.text}</p>
        {r.photos.length > 0 && <div className="mt-4 flex gap-2">{r.photos.map((url, i) => <button key={url} onClick={() => setViewer({ id: r.id, start: i })} aria-label={`View photo ${i + 1} from ${r.name}`} className="relative size-20 overflow-hidden rounded-xl bg-panel transition-transform hover:scale-[1.04]"><Image src={url} alt="" fill sizes="80px" className="object-cover" /></button>)}</div>}
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm" style={plain}><span className="font-semibold">{r.name}</span>{r.verified && <span className="rounded-full bg-panel px-2.5 py-0.5 text-xs">Verified buyer</span>}<span className="text-muted">Bought {r.bought} · {r.fit}</span></p>

        <div className="pt-5"><div className="flex items-center gap-3 rounded-2xl bg-panel p-2.5 pr-3">
          <span className="cutout relative size-14 shrink-0 overflow-hidden rounded-xl bg-[#eeece6]">{p.photos[0] && <Image src={p.photos[0].url} alt="" fill sizes="56px" className="object-contain p-1" />}</span>
          <div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-semibold leading-snug" style={plain}>{p.name}</p><p className="text-sm text-muted" style={plain}>{p.reference ? `${p.reference} · ` : ''}{sellable(p) ? cash(p.price) : 'Sold out'}</p></div>
          <button onClick={() => setViewer({ id: r.id, start: 0 })} className="font-display inline-flex min-h-10 shrink-0 items-center rounded-full bg-ink px-4 text-xs uppercase text-paper hover:opacity-85">{sellable(p) ? 'Shop' : 'View'}</button></div>
          <button onClick={() => setLiked(o => ({ ...o, [r.id]: !o[r.id] }))} aria-pressed={!!liked[r.id]} className={`mt-3 inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${liked[r.id] ? 'border-ink bg-panel' : 'border-line hover:bg-panel'}`} style={plain}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill={liked[r.id] ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M7 11v9H3v-9ZM7 11l4-8c2 0 3 1.5 2.5 3.5L13 9h6a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 17.6 20H7" /></svg>Helpful · {r.helpful + (liked[r.id] ? 1 : 0)}</button></div>
      </article> })}
    </div>

    <WriteReview products={products} />
    {sample && <p role="note" className="mt-10 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-muted" style={plain}>Sample reviews. Real customer reviews and uploads will replace these.</p>}

    {viewer && cur && bySlug(cur.slug) && <Viewer key={`${viewer.id}`} review={cur} product={bySlug(cur.slug)} start={viewer.start} add={add} onClose={() => setViewer(null)} />}
  </section>
}

/* ---------- write a review (with photo upload preview) ---------- */
function WriteReview({ products }: { products: Item[] }) {
  const [rating, setRating] = useState(0)
  const [sent, setSent] = useState(false)
  const [photos, setPhotos] = useState<string[]>([])
  const field = 'min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink focus:border-ink focus:outline-none'
  const submit = (e: FormEvent) => { e.preventDefault(); if (rating) setSent(true) }
  const pick = (files: FileList | null) => { if (!files) return; setPhotos(p => [...p, ...[...files].slice(0, 4 - p.length).map(f => URL.createObjectURL(f))]) }
  return <form id="write-review" onSubmit={submit} className="mt-14 grid scroll-mt-28 gap-4 rounded-3xl border border-line bg-paper p-5 sm:p-8">
    <h2 className="font-editorial text-3xl">Write a review</h2>
    {sent ? <><p role="status" className="font-semibold">Thank you for your review.</p><p className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-muted">Preview only: reviews aren’t saved yet. They will appear here after the backend is connected and a review is approved.</p></> : <>
      <div><p className="mb-2 text-sm font-semibold">Your rating</p><div className="flex gap-1" role="radiogroup" aria-label="Your rating">{[1, 2, 3, 4, 5].map(i => <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i} star${i > 1 ? 's' : ''}`} onClick={() => setRating(i)} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-panel"><svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill={i <= rating ? '#d1242a' : 'none'} stroke="#d1242a" strokeWidth="1.5" strokeLinejoin="round"><path d={star} /></svg></button>)}</div></div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-semibold">Name<input required className={field} autoComplete="name" /></label><label className="grid gap-1.5 text-sm font-semibold">Product<select className={field}>{products.map(p => <option key={p.slug}>{p.name}{p.reference ? ` · ${p.reference}` : ''}</option>)}</select></label></div>
      <label className="grid gap-1.5 text-sm font-semibold">Title<input required className={field} /></label>
      <label className="grid gap-1.5 text-sm font-semibold">Your review<textarea required rows={4} className={field} /></label>
      <div><p className="mb-2 text-sm font-semibold">Photos <span className="font-normal text-muted" style={plain}>(optional, up to 4)</span></p>
        <div className="flex flex-wrap gap-2">{photos.map((u, i) => <span key={u} className="relative size-20 overflow-hidden rounded-xl bg-panel"><img src={u} alt={`Upload ${i + 1}`} className="size-full object-cover" /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(p => p.filter((_, n) => n !== i))} className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-ink text-xs text-paper">×</button></span>)}
          {photos.length < 4 && <label className="grid size-20 cursor-pointer place-items-center rounded-xl border border-dashed border-line text-2xl text-muted hover:bg-panel"><span aria-hidden="true">+</span><span className="sr-only">Add photos</span><input type="file" accept="image/*" multiple className="sr-only" onChange={e => { pick(e.target.files); e.target.value = '' }} /></label>}</div></div>
      <button disabled={!rating} className="font-display inline-flex min-h-12 w-fit items-center justify-center rounded-full bg-ink px-6 text-sm uppercase text-paper disabled:opacity-50">Submit review</button>
      {!rating && <p className="text-sm text-muted">Choose a star rating to continue.</p>}</>}
  </form>
}

/** Average rating and count of the SAMPLE reviews for a product slug. */
export function reviewStats(slug: string) {
  const list = reviews.filter(r => r.slug === slug)
  const count = list.length
  return { count, average: count ? list.reduce((n, r) => n + r.stars, 0) / count : 0 }
}
