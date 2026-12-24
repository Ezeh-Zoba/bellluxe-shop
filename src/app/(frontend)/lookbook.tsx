'use client'

// Shop-the-look: styled outfits where every piece can be sized and added to the bag together.
// Look compositions are SAMPLE editorial pairings; swap for CMS/Firestore data later.
import Image from 'next/image'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { useMarket } from '@/components/market-context'
import { isSoldOut } from '@/components/stock'
import type { Item } from '@/lib/store-data'
import type { Look } from '@/lib/types'

type AddFn = (p: Item, variant: number, size: string, qty: number, from?: DOMRect) => void

const kicker = 'font-display text-xs font-medium uppercase tracking-[.18em] text-muted'
const plain = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
const SIZES = ['S', 'M', 'L', 'XL', 'XXL']


const sizesOf = (p: Item) => p.variants[0]?.sizes ?? []
const sellable = (p: Item) => !isSoldOut(p)
const titleOf = (p: Item) => (p.reference ? `${p.name} · ${p.reference}` : p.name)

function Check({ on }: { on: boolean }) {
  return <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border text-xs transition-colors ${on ? 'border-brand bg-brand text-on-brand' : 'border-line'}`}>{on && <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}</span>
}

function LookCard({ index, look, products, add }: { index: number; look: Look; products: Item[]; add: AddFn }) {
  const { fmt: cash } = useMarket()
  // Pieces come from the live catalogue, in the order the admin chose. Archived or deleted products are skipped.
  const pieces = look.products.flatMap(s => products.find(p => p.slug === s && p.availability !== 'archive') ?? [])
  const [on, setOn] = useState<Record<string, boolean>>({})
  const [pick, setPick] = useState<Record<string, string>>({})
  const [hover, setHover] = useState<string | null>(null)
  const [added, setAdded] = useState(0)
  const boxes = useRef<Record<string, HTMLElement | null>>({})

  const included = (p: Item) => sellable(p) && on[p.slug] !== false
  const chosen = pieces.filter(included)
  const soldOut = pieces.filter(p => !sellable(p))
  const missing = chosen.filter(p => sizesOf(p).length > 0 && !pick[p.slug])
  const total = chosen.reduce((n, p) => n + p.price, 0)
  const needSize = chosen.some(p => sizesOf(p).length > 0)
  const firstSized = chosen.find(q => sizesOf(q).length > 0)
  const allPicked = needSize && chosen.filter(p => sizesOf(p).length > 0).every(p => pick[p.slug] === pick[firstSized!.slug])
  const same = (s: string) => setPick(o => { const next = { ...o }; chosen.forEach(p => { if (sizesOf(p).includes(s)) next[p.slug] = s }); return next })
  const addLook = () => {
    chosen.forEach(p => add(p, 0, pick[p.slug] ?? '', 1, boxes.current[p.slug]?.getBoundingClientRect()))
    setAdded(chosen.length); setTimeout(() => setAdded(0), 3000)
  }
  const three = pieces.length >= 3 && !look.image
  const list = (xs: Item[]) => xs.length < 2 ? xs.map(x => x.name).join('') : `${xs.slice(0, -1).map(x => x.name).join(', ')} and ${xs[xs.length - 1].name}`

  return <article id={`look-${look.slug}`} className="scroll-mt-28 overflow-hidden rounded-[2rem] border border-line bg-paper">
    <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      {/* editorial collage: top-aligned, 4:5 tiles */}
      <div className="p-3 sm:p-5 lg:self-start lg:p-6">
        <div className={`grid w-full gap-2 rounded-3xl bg-[#e6e3db] p-2 grid-cols-2 `}>
          {look.image && <figure className="m-0 col-span-2 aspect-[4/5] overflow-hidden rounded-2xl bg-[#eeece6] sm:aspect-[5/4]"><Image src={look.image.url} alt={look.image.alt || look.title} width={1000} height={1250} sizes="(max-width:1024px) 90vw, 50vw" className="size-full object-cover" /></figure>}
          {pieces.map((p, i) => {
            const ok = sellable(p)
            return <figure key={p.slug} ref={el => { boxes.current[p.slug] = el }} onMouseEnter={() => setHover(p.slug)} onMouseLeave={() => setHover(null)}
              className={`cutout relative m-0 overflow-hidden rounded-2xl bg-[#eeece6] transition-all duration-300 ${three && i === 0 ? 'col-span-2 aspect-[5/4]' : 'aspect-[4/5]'} ${hover === p.slug ? 'ring-2 ring-ink' : ''} ${ok && on[p.slug] === false ? 'opacity-60' : ''}`}>
              {p.photos[0] && <Image src={p.photos[0].url} alt={p.photos[0].alt || p.name} fill sizes="(max-width:1024px) 45vw, 28vw" className={`object-cover transition-transform duration-500 hover:scale-105 ${ok ? '' : 'grayscale'}`} />}
              <span aria-hidden="true" className="absolute left-2.5 top-2.5 grid size-7 place-items-center rounded-full bg-brand text-xs text-on-brand" style={plain}>{i + 1}</span>
              {!ok && <span className="absolute right-2.5 top-2.5 rounded-full bg-brand px-2.5 py-1 text-xs font-semibold text-on-brand" style={plain}>Sold out</span>}
            </figure>
          })}
        </div>
      </div>

      {/* shop panel */}
      <div className="flex min-w-0 flex-col p-5 sm:p-7 lg:py-8 lg:pl-2 lg:pr-8">
        <p className={kicker}>Look {String(index + 1).padStart(2, '0')} · {pieces.length} pieces</p>
        <h2 className="mt-1 font-editorial text-3xl sm:text-4xl">{look.title}</h2>
        {look.note && <p className="mt-2 text-muted">{look.note}</p>}

        <ul className="mt-5 divide-y divide-line border-y border-line">{pieces.map((p, i) => {
          const ok = sellable(p); const sizes = sizesOf(p); const active = included(p)
          const status = !ok ? <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-on-brand">Sold out</span>
            : active && sizes.length > 0 ? (pick[p.slug] ? <span className="rounded-full border border-line px-2 py-0.5 text-xs">Size {pick[p.slug]}</span> : <span className="rounded-full border border-ink px-2 py-0.5 text-xs font-semibold">Size needed</span>)
            : !active ? <span className="text-xs">Not included</span> : null
          return <li key={p.slug} onMouseEnter={() => setHover(p.slug)} onMouseLeave={() => setHover(null)} className="py-3.5">
            <div className="flex items-start gap-3">
              {ok ? <button role="checkbox" aria-checked={active} aria-label={`Include ${p.name}`} onClick={() => setOn(o => ({ ...o, [p.slug]: !active }))} className="-my-2 grid size-11 shrink-0 place-items-center"><Check on={active} /></button> : <span className="-my-2 size-11 shrink-0" />}
              <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-panel text-xs text-muted" style={plain}>{i + 1}</span>
              <div className="min-w-0 flex-1" style={plain}>
                <Link href={`/shop/${p.slug}`} className={`block font-semibold leading-snug hover:underline ${active ? '' : 'text-muted'} ${ok && !active ? 'line-through decoration-1' : ''}`}>{p.name}{p.reference ? <span className="font-normal text-muted no-underline"> · {p.reference}</span> : null}</Link>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted"><span data-price>{cash(p.price)}{ok && sizes.length === 0 ? ' · One size' : ''}</span>{status}</p>
              </div>
            </div>
            {ok && active && sizes.length > 0 && <div className="mt-2.5 flex flex-wrap gap-1.5 sm:pl-[4.75rem]" role="group" aria-label={`Size for ${titleOf(p)}`}>{sizes.map(s => <button key={s} aria-pressed={pick[p.slug] === s} onClick={() => setPick(o => ({ ...o, [p.slug]: s }))} className={`min-h-10 min-w-11 rounded-full border px-3 text-sm transition-colors ${pick[p.slug] === s ? 'border-brand bg-brand text-on-brand' : 'border-line hover:bg-panel'}`} style={plain}>{s}</button>)}</div>}
          </li>
        })}</ul>

        {needSize && <div className="mt-4 flex flex-wrap items-center gap-2"><span className="text-sm text-muted" style={plain}>Same size for all</span>{SIZES.map(s => <button key={s} aria-pressed={allPicked && pick[firstSized!.slug] === s} onClick={() => same(s)} className={`min-h-10 min-w-11 rounded-full border px-3 text-sm transition-colors ${allPicked && pick[firstSized!.slug] === s ? 'border-ink bg-panel' : 'border-line hover:bg-panel'}`} style={plain}>{s}</button>)}</div>}

        <div className="mt-auto pt-6">
          {soldOut.length > 0 && <p role="note" className="mb-3 rounded-xl border border-line bg-panel px-3 py-2.5 text-sm" style={plain}><span className="font-semibold">{list(soldOut)}</span> {soldOut.length > 1 ? 'are' : 'is'} sold out, so {soldOut.length > 1 ? 'they are' : 'it is'} left out of this price and your bag.</p>}
          <div className="flex items-baseline justify-between gap-3" style={plain}><span className="text-sm text-muted">{chosen.length} {chosen.length === 1 ? 'piece' : 'pieces'} selected</span><span data-price className="font-editorial text-3xl">{cash(total)}</span></div>
          {missing.length > 0 && <p className="mt-1 text-sm" style={plain} aria-live="polite">Still needs a size: <span className="font-semibold">{list(missing)}</span></p>}
          <button disabled={chosen.length === 0 || missing.length > 0 || added > 0} onClick={addLook} className="font-display mt-3 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-brand px-6 text-sm uppercase text-on-brand transition-all hover:opacity-85 active:scale-[.99] disabled:cursor-not-allowed disabled:border disabled:border-ink/40 disabled:bg-panel disabled:text-ink disabled:hover:opacity-100">
            {added > 0 ? `✓ ${added} added to bag` : chosen.length === 0 ? 'Select a piece' : missing.length > 0 ? `Choose ${missing.length === 1 ? 'a size' : `${missing.length} sizes`} to continue` : `Add ${soldOut.length > 0 || chosen.length < pieces.length ? `${chosen.length} ${chosen.length === 1 ? 'piece' : 'pieces'}` : 'the look'} to bag · ${cash(total)}`}
          </button>
          <p className="mt-2 text-center text-sm text-muted" style={plain}>Untick anything you already own. Each piece keeps its own size.</p>
        </div>
      </div>
    </div>
  </article>
}

/** `sample` shows the "placeholder content" note; the owner of the page should pass it only in mock mode. */
export function Lookbook({ looks, products, add, sample = false }: { looks: Look[]; products: Item[]; add: AddFn; sample?: boolean }) {
  return <section className="mx-auto w-full max-w-[1300px] px-4 py-10 sm:px-9 sm:py-16">
    <p className={kicker}>Belluxe Studios / Editorial</p>
    <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-6xl">The Lookbook</h1>
    <p className="mt-4 max-w-xl text-muted">Outfits put together for you. Pick your sizes and add a whole look to the bag in one tap, or untick what you already own.</p>
    <nav aria-label="Jump to a look" className="mt-6 flex gap-2 overflow-x-auto [scrollbar-width:none]">{looks.map((l, i) => <a key={l.slug} href={`#look-${l.slug}`} className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-line px-4 text-sm hover:bg-panel" style={plain}>{String(i + 1).padStart(2, '0')} · {l.title}</a>)}</nav>
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 sm:gap-10">{looks.map((l, i) => <LookCard key={l.slug} index={i} look={l} products={products} add={add} />)}</div>
    {looks.length === 0 && <p className="mt-8 rounded-2xl border border-line bg-panel p-6 text-muted">New looks are on the way. In the meantime, <Link href="/shop" className="underline underline-offset-4">browse the shop</Link>.</p>}
    {sample && <p role="note" className="mt-10 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-muted">Sample content. Look pairings and notes will be replaced with the Belluxe team’s own styling.</p>}
  </section>
}
