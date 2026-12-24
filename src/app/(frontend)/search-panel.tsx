'use client'

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMarket } from '@/components/market-context'
import { isSoldOut } from '@/components/stock'
import { productTitle } from '@/components/ui'
import type { Item } from '@/lib/store-data'

const KEY = 'belluxe-recent-searches'
const kicker = 'font-display text-xs font-medium uppercase tracking-[.18em]'
const sans = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const words = (s: string) => norm(s).split(/[^a-z0-9]+/).filter(Boolean)

// True when a and b differ by at most one inserted, missing or swapped letter.
function near(a: string, b: string) {
  if (a === b) return true
  const d = a.length - b.length
  if (Math.abs(d) > 1) return false
  if (d === 0) {
    let i = 0
    while (a[i] === b[i]) i++
    if (a[i + 1] === b[i] && a[i] === b[i + 1] && a.slice(i + 2) === b.slice(i + 2)) return true
    return a.slice(i + 1) === b.slice(i + 1)
  }
  const [l, s] = d > 0 ? [a, b] : [b, a]
  let i = 0
  while (i < s.length && l[i] === s[i]) i++
  return l.slice(i + 1) === s.slice(i)
}

// Score a token against a list of words: 3 prefix/substring, 1 typo-tolerant, 0 none.
function tokenScore(t: string, ws: string[]) {
  let best = 0
  for (const w of ws) {
    if (w.startsWith(t)) return 3
    if (t.length > 1 && w.includes(t)) best = Math.max(best, 2)
    else if (t.length >= 4 && w.length >= 3 && (near(t, w) || near(t, w.slice(0, t.length)) || near(t, w.slice(0, t.length + 1)))) best = Math.max(best, 1)
  }
  return best
}

type Hit = { p: Item; score: number }
export function searchProducts(products: Item[], query: string): Item[] {
  const tokens = words(query)
  if (!tokens.length) return []
  const hits: Hit[] = []
  for (const p of products) {
    const nameW = words(p.name)
    const otherW = words([p.reference, p.collection, ...p.categories, ...p.variants.map(v => v.color)].filter(Boolean).join(' '))
    let total = 0, ok = true
    for (const t of tokens) {
      const n = tokenScore(t, nameW), o = tokenScore(t, otherW)
      if (!n && !o) { ok = false; break }
      total += n * 2 + o
    }
    if (ok) hits.push({ p, score: total + (isSoldOut(p) ? 0 : 0.5) })
  }
  return hits.sort((a, b) => b.score - a.score).map(h => h.p)
}

// Wraps the parts of `text` that match the query in <mark>.
function Highlight({ text, query }: { text: string; query: string }) {
  const tokens = words(query)
  if (!tokens.length) return <>{text}</>
  const parts = text.split(/(\s+|[-–—/.,()]+)/)
  return <>{parts.map((part, i) => {
    const w = norm(part)
    const hit = w && tokens.some(t => w.includes(t) || (t.length >= 4 && w.length >= 3 && (near(t, w) || near(t, w.slice(0, t.length)))))
    if (!hit) return part
    const t = tokens.find(x => w.includes(x))
    if (t) { const at = w.indexOf(t); return <span key={i}>{part.slice(0, at)}<mark style={sans} className="rounded-sm bg-ink/10 px-0.5 font-bold text-inherit">{part.slice(at, at + t.length)}</mark>{part.slice(at + t.length)}</span> }
    return <mark key={i} style={sans} className="rounded-sm bg-ink/10 px-0.5 font-bold text-inherit">{part}</mark>
  })}</>
}

const browse = [['New Arrivals', '/shop?category=New+Arrivals'], ['Collections', '/collections'], ['Lookbook', '/lookbook'], ['Reviews', '/reviews']] as const

export default function SearchPanel({ products, onOpen, onSeeAll, onGo, thumb }: {
  products: Item[]
  onOpen: (p: Item) => void
  onSeeAll: (query: string) => void
  onGo: (href: string) => void
  thumb: (p: Item) => ReactNode
}) {
  const { fmt: cash } = useMarket()
  const id = useId()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState<string[]>([])
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => { try { setRecent(JSON.parse(localStorage.getItem(KEY) ?? '[]').filter((x: unknown) => typeof x === 'string').slice(0, 6)) } catch { /* ignore */ } }, [])
  const store = (next: string[]) => { setRecent(next); try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* ignore */ } }
  const remember = (term: string) => { const t = term.trim(); if (t.length > 1) store([t, ...recent.filter(r => r.toLowerCase() !== t.toLowerCase())].slice(0, 6)) }

  const query = q.trim()
  const hits = useMemo(() => searchProducts(products, query), [products, query])
  const shown = hits.slice(0, 8)
  const hasMore = hits.length > shown.length
  const idx = Math.min(active, Math.max(shown.length - 1, 0))
  const popular = useMemo(() => {
    const cats = [...new Set(products.flatMap(p => p.categories))]
    const colors = [...new Set(products.flatMap(p => p.variants.map(v => v.color)).filter((c): c is string => Boolean(c)))]
    return [...cats, ...colors].slice(0, 8)
  }, [products])
  const suggestions = popular.slice(0, 5)

  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [idx, query])

  const pick = (p: Item) => { remember(query); onOpen(p) }
  const seeAll = () => { remember(query); onSeeAll(query) }
  const set = (v: string) => { setQ(v); setActive(0) }
  function key(e: React.KeyboardEvent) {
    if (!shown.length) { if (e.key === 'Enter' && query) { e.preventDefault(); seeAll() } return }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((idx + 1) % shown.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((idx - 1 + shown.length) % shown.length) }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[idx]) pick(shown[idx]) }
    else if (e.key === 'Home' && e.ctrlKey) { setActive(0) }
  }
  const chip = 'min-h-11 rounded-full border border-line px-4 text-sm transition-colors hover:bg-panel'

  return <div style={sans} className="[&_button]:!font-[family-name:var(--font-sans)] [&_button]:!normal-case [&_button]:!tracking-normal">
    <div className="relative">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M21 21l-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" /></svg>
      <input role="combobox" aria-expanded={shown.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list" aria-label="Search the collection" aria-activedescendant={shown.length ? `${id}-o${idx}` : undefined}
        type="text" autoFocus autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" placeholder="Search pieces, colours, collections…" value={q} onChange={e => set(e.target.value)} onKeyDown={key}
        className="min-h-12 w-full rounded-full border border-line bg-paper pr-12 pl-12 text-base text-ink placeholder:text-muted focus:border-ink focus:outline-none" />
      {q && <button type="button" aria-label="Clear search" onClick={() => { set(''); (document.querySelector(`[aria-controls="${id}-list"]`) as HTMLInputElement | null)?.focus() }} className="absolute top-1/2 right-1.5 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-panel hover:text-ink"><svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
    </div>

    <p role="status" aria-live="polite" className="sr-only">{query ? (hits.length ? `${hits.length} ${hits.length === 1 ? 'result' : 'results'} found` : 'No results found') : ''}</p>

    {query ? (shown.length ? <div className="mt-5">
      <p className={`${kicker} text-muted`}>{hits.length} {hits.length === 1 ? 'result' : 'results'}</p>
      <ul ref={list} role="listbox" id={`${id}-list`} aria-label="Search results" className="mt-2 divide-y divide-line">
        {shown.map((p, i) => {
          const sold = isSoldOut(p)
          return <li key={p.slug} id={`${id}-o${i}`} role="option" aria-selected={i === idx} onMouseMove={() => i !== idx && setActive(i)} onClick={() => pick(p)}
            className={`grid cursor-pointer grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2 sm:grid-cols-[4rem_minmax(0,1fr)_auto] ${i === idx ? 'bg-panel' : ''}`}>
            <span className="cutout relative block aspect-[4/5] w-full bg-[#eeece6]">{thumb(p)}</span>
            <span className="min-w-0">
              <span className="line-clamp-2 text-sm font-semibold leading-snug" style={sans}><Highlight text={productTitle(p)} query={query} /></span>
              <span className="block truncate text-xs text-muted">{[productTitle(p) === p.name ? p.reference : null, p.categories[0], p.collection].filter(Boolean).join(' · ') || 'Belluxe Studios'}</span>
            </span>
            <span className="flex flex-col items-end gap-1 text-sm">
              <span data-price className={sold ? 'text-muted' : ''}>{cash(p.price)}</span>
              {sold && <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">Sold out</span>}
            </span>
          </li>
        })}
      </ul>
      <button type="button" onClick={seeAll} className="font-display mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full border border-line px-6 text-sm font-medium uppercase hover:bg-panel" style={{ fontFamily: 'var(--font-display)', textTransform: 'uppercase', letterSpacing: '.04em' }}>
        See all {hits.length} {hits.length === 1 ? 'result' : 'results'}{hasMore ? '' : ' in shop'}
      </button>
    </div> : <div className="mt-8 rounded-2xl border border-line p-6 text-center">
      <p className="font-editorial text-2xl">No results for “{query}”</p>
      <p className="mt-2 text-sm text-muted">Check the spelling or try a broader word like a category or colour.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">{suggestions.map(s => <button key={s} type="button" className={chip} onClick={() => set(s)}>{s}</button>)}</div>
      <div className="mt-5 flex flex-wrap justify-center gap-x-5 text-sm underline underline-offset-4">{browse.slice(0, 2).map(([n, h]) => <button key={n} type="button" className="min-h-11" onClick={() => onGo(h)}>{n}</button>)}<button type="button" className="min-h-11" onClick={() => onGo('/shop')}>Shop everything</button></div>
    </div>) : <div className="mt-6 grid gap-7">
      {recent.length > 0 && <section aria-label="Recent searches">
        <div className="flex items-center justify-between"><h3 className={`${kicker} text-muted`}>Recent searches</h3><button type="button" onClick={() => store([])} className="min-h-11 px-1 text-sm text-muted underline underline-offset-4 hover:text-ink">Clear all</button></div>
        <ul className="-mt-1 flex flex-wrap gap-2">{recent.map(r => <li key={r} className="inline-flex items-center rounded-full border border-line">
          <button type="button" className="min-h-11 rounded-l-full pr-2 pl-4 text-sm hover:bg-panel" onClick={() => set(r)}>{r}</button>
          <button type="button" aria-label={`Remove ${r} from recent searches`} className="inline-flex min-h-11 min-w-10 items-center justify-center rounded-r-full text-muted hover:bg-panel hover:text-ink" onClick={() => store(recent.filter(x => x !== r))}><svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        </li>)}</ul>
      </section>}
      <section aria-label="Popular searches">
        <h3 className={`${kicker} text-muted`}>Popular</h3>
        <ul className="mt-3 flex flex-wrap gap-2">{popular.map(s => <li key={s}><button type="button" className={chip} onClick={() => set(s)}>{s}</button></li>)}</ul>
      </section>
      <section aria-label="Browse">
        <h3 className={`${kicker} text-muted`}>Browse</h3>
        <ul className="mt-2 divide-y divide-line border-y border-line">{browse.map(([n, h]) => <li key={n}><button type="button" onClick={() => onGo(h)} className="flex min-h-12 w-full items-center justify-between text-left text-sm">{n}<svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg></button></li>)}</ul>
      </section>
    </div>}
  </div>
}

