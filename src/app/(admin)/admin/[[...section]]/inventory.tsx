'use client'

// Inventory: edit the stock count of each product in place. Adding or removing units goes through an atomic
// adjustStock, so it stays correct while orders are being paid. Paid orders subtract from the count automatically.
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import ActionMenu from '@/components/action-menu'
import type { Product } from '@/lib/types'
import { fmtDate, LOW_STOCK_THRESHOLD, productStatus, stockState, type StockAlertRow, type StockState } from '../../_lib/shared'
import { adjustStockAction, notifyWaitingAction, setStockAction } from './actions'
import { Badge, btnSmall, Chips, DataTable, Empty, fieldClass, FilterSummary, nm, PageHead, SearchBox, Stat, Thumb, Toolbar, useAction } from './ui'

type Filter = 'all' | 'low' | 'sold-out' | 'untracked' | 'archive'

const rank = (p: Product) => (p.availability === 'archive' ? 4 : ({ 'sold-out': 0, low: 1, ok: 2, untracked: 3 } as Record<StockState, number>)[stockState(p.stock)])
/** Low, sold out and untracked only describe products that are on sale; archived pieces have their own filter. */
const inFilter = (p: Product, f: Filter) => (f === 'all' ? true : f === 'archive' ? p.availability === 'archive' : p.availability === 'available' && stockState(p.stock) === f)

/** The toast after a stock change that may have emailed customers who were waiting for the product. */
const stockToast = (base: string) => (r: { notified: number }) => (r.notified > 0 ? `${base}. Notified ${r.notified} customer${r.notified === 1 ? '' : 's'}` : base)

export default function Inventory({ products, alerts, initialQuery }: { products: Product[]; alerts: StockAlertRow[]; initialQuery?: string }) {
  const router = useRouter()
  const { run } = useAction()
  const [q, setQ] = useState(initialQuery ?? '')
  const [filter, setFilter] = useState<Filter>('all')

  const waiting = useMemo(() => { const m = new Map<string, number>(); for (const a of alerts) m.set(a.slug, (m.get(a.slug) ?? 0) + 1); return m }, [alerts])
  const count = (f: Filter) => products.filter(p => inFilter(p, f)).length
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return products
      .filter(p => inFilter(p, filter) && (!needle || `${p.name} ${p.reference ?? ''} ${p.slug}`.toLowerCase().includes(needle)))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
  }, [products, filter, q])

  return <>
    <PageHead title="Inventory" sub={`Stock counts drop automatically when an order is paid. Low means ${LOW_STOCK_THRESHOLD} or fewer.`} />
    <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
      <Stat label="Low stock" short="Low" value={String(count('low'))} />
      <Stat label="Sold out" short="Sold out" value={String(count('sold-out'))} />
      <Stat label="Not counted" short="No count" value={String(count('untracked'))} hint="Always available" />
    </div>
    <Toolbar
      tabs={<Chips label="Filter by stock" value={filter} onChange={setFilter} options={[{ v: 'all', n: 'All', count: count('all') }, { v: 'low', n: 'Low', count: count('low') }, { v: 'sold-out', n: 'Sold out', count: count('sold-out') }, { v: 'untracked', n: 'Untracked', count: count('untracked') }, { v: 'archive', n: 'Archive', count: count('archive') }]} />}
      search={<SearchBox value={q} onChange={setQ} label="Search inventory" />} />
    <FilterSummary shown={shown.length} total={products.length} active={filter !== 'all' || !!q.trim()} onClear={() => { setFilter('all'); setQ('') }} />
    {alerts.length > 0 && <AlertsPanel alerts={alerts} products={products} />}
    <DataTable head={['Product', 'On hand', 'Status', '']} minWidth={600}
      empty={products.length === 0 ? <Empty title="No products yet" body="Add products first, then manage their stock here." /> : <Empty title="Nothing matches" body="Try a different search or filter." />}
      rows={shown.map(p => {
        const tracked = p.stock != null
        const wait = waiting.get(p.slug) ?? 0
        const status = <span className="flex flex-wrap items-center gap-1.5"><Badge>{stockState(p.stock) === 'untracked' && p.availability === 'available' ? 'Untracked' : productStatus(p)}</Badge>{wait > 0 && <span className="inline-flex items-center rounded-full bg-[var(--info)]/10 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[var(--info)]" style={nm}>{wait} waiting</span>}</span>
        const menu = <ActionMenu key="a" label={`Actions for ${p.name} stock`} items={[
          { label: 'Add 10 units', disabled: !tracked, onSelect: () => run(() => adjustStockAction(p.slug, 10), stockToast('Added 10 units')) },
          { label: 'Add 50 units', disabled: !tracked, onSelect: () => run(() => adjustStockAction(p.slug, 50), stockToast('Added 50 units')) },
          { label: 'Set to zero (sold out)', disabled: !tracked || p.stock === 0, onSelect: () => run(() => setStockAction(p.slug, 0), 'Marked sold out') },
          { label: 'Stop counting stock', disabled: !tracked, onSelect: () => run(() => setStockAction(p.slug, null), 'Stock is no longer counted') },
          { label: 'Notify waiting customers', disabled: wait === 0 || (p.stock != null && p.stock <= 0), onSelect: () => run(() => notifyWaitingAction(p.slug), r => (r.notified > 0 ? `Notified ${r.notified} customer${r.notified === 1 ? '' : 's'}` : 'Nobody was waiting')) },
          { label: 'Edit product', separatorBefore: true, onSelect: () => router.push(`/admin/products?edit=${encodeURIComponent(p.slug)}`) },
        ]} />
        const who = <><p className="font-semibold max-sm:line-clamp-2 sm:truncate" style={nm}>{p.name}</p><p className="truncate text-muted" style={nm}>{p.reference ?? p.categories.join(', ')}</p></>
        return {
          key: p.slug,
          // Phones: the stepper gets a full row of its own so the count is never squeezed.
          mobile: <div className="grid gap-2.5 py-3 pr-1.5 pl-4">
            <div className="flex items-start gap-3"><Thumb src={p.photos[0]?.url} /><div className="min-w-0 flex-1 pt-0.5">{who}</div>{menu}</div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pr-2.5"><StockCell product={p} />{status}</div>
          </div>,
          cells: [
            <div key="n" className="flex items-center gap-3"><Thumb src={p.photos[0]?.url} /><div className="min-w-0 flex-1">{who}</div></div>,
            <StockCell key="c" product={p} />,
            status,
            menu,
          ],
        }
      })} />
  </>
}

/** Stepper for a counted product; for an uncounted one, a box to start counting from a number. */
function StockCell({ product: p }: { product: Product }) {
  const { run, pending } = useAction()
  const stock = p.stock
  const [draft, setDraft] = useState(stock == null ? '' : String(stock))
  useEffect(() => { setDraft(stock == null ? '' : String(stock)) }, [stock])

  const commit = () => run(() => setStockAction(p.slug, draft.trim()), stockToast('Stock updated'))
  const onEnter = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); void commit() } }

  if (stock == null) {
    return <div className="flex items-center gap-2"><input inputMode="numeric" aria-label={`Start counting ${p.name} from`} placeholder="Start at…" value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={onEnter} className={`${fieldClass} min-h-9 w-24 text-center`} />
      <button type="button" className={btnSmall} disabled={pending || !draft.trim()} onClick={commit}>Count stock</button></div>
  }
  const dirty = draft.trim() !== String(stock)
  // 40px buttons on touch screens (32px with a mouse); the count box never shrinks below 56px so digits are never clipped.
  const step = 'inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line text-lg leading-none hover:bg-panel disabled:cursor-not-allowed disabled:border-dashed disabled:bg-panel/60 disabled:text-muted/50 disabled:hover:bg-panel/60 sm:size-8'
  return <div className="flex items-center gap-1.5 whitespace-nowrap">
    <button type="button" aria-label={`Remove one ${p.name}`} disabled={pending || stock <= 0} onClick={() => run(() => adjustStockAction(p.slug, -1), 'Removed one unit')} className={step}>−</button>
    <input inputMode="numeric" aria-label={`Stock for ${p.name}`} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={onEnter} className={`min-h-10 w-16 min-w-14 shrink-0 rounded-xl border border-line bg-paper px-1 text-center text-sm focus:border-ink sm:min-h-8 ${stock <= 0 ? 'text-[#d1242a]' : stock <= LOW_STOCK_THRESHOLD ? 'text-[var(--warn)]' : ''}`} />
    <button type="button" aria-label={`Add one ${p.name}`} disabled={pending} onClick={() => run(() => adjustStockAction(p.slug, 1), stockToast('Added one unit'))} className={step}>+</button>
    {dirty && <button type="button" className={btnSmall} disabled={pending} onClick={commit}>Set to {draft.trim() || '…'}</button>}
  </div>
}

const PRODUCTS_PER_PAGE = 8
const REQUESTS_PER_PAGE = 10

/**
 * Back-in-stock requests that have not been emailed yet, grouped by product.
 * Built to stay usable with hundreds of requests: products are listed collapsed (name, how many are waiting, the newest
 * request, whether stock has come back), searchable by product or email, and sorted by most waiting or newest. Opening a
 * product shows its requests 10 at a time. Nothing is ever hidden behind an "and N more" with no way to reach it.
 */
function AlertsPanel({ alerts, products }: { alerts: StockAlertRow[]; products: Product[] }) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'most' | 'newest'>('most')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [productsShown, setProductsShown] = useState(PRODUCTS_PER_PAGE)
  const [requestsShown, setRequestsShown] = useState<Record<string, number>>({})
  const [copied, setCopied] = useState('')
  const byslug = useMemo(() => new Map(products.map(p => [p.slug, p])), [products])

  const groups = useMemo(() => {
    const m = new Map<string, StockAlertRow[]>()
    for (const a of alerts) m.set(a.slug, [...(m.get(a.slug) ?? []), a])
    const needle = q.trim().toLowerCase()
    const rows = [...m.entries()].map(([slug, list]) => {
      const name = byslug.get(slug)?.name ?? slug
      const sorted = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) // newest first
      const hit = !needle || name.toLowerCase().includes(needle) || sorted.some(a => a.email.toLowerCase().includes(needle))
      // Searching for an email narrows the open list to that email, so the match is the first thing seen.
      const visible = needle && !name.toLowerCase().includes(needle) ? sorted.filter(a => a.email.toLowerCase().includes(needle)) : sorted
      return { slug, name, all: sorted, visible, hit, newest: sorted[0]?.createdAt ?? '' }
    }).filter(r => r.hit)
    return rows.sort((a, b) => (sort === 'most' ? b.all.length - a.all.length || b.newest.localeCompare(a.newest) : b.newest.localeCompare(a.newest)))
  }, [alerts, byslug, q, sort])

  const toggle = (slug: string) => setOpen(s => { const n = new Set(s); if (n.has(slug)) n.delete(slug); else n.add(slug); return n })
  async function copyEmails(slug: string, list: StockAlertRow[]) {
    try { await navigator.clipboard.writeText([...new Set(list.map(a => a.email))].join(', ')); setCopied(slug); setTimeout(() => setCopied(c => (c === slug ? '' : c)), 2000) } catch { /* clipboard blocked: nothing to do */ }
  }
  const products_ = groups.length
  const many = alerts.length > 8 || products_ > 4

  return <details open className="mb-4 rounded-3xl border border-line bg-paper px-5 py-3">
    <summary className="flex min-h-10 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">Back-in-stock requests <span className="rounded-full bg-[var(--info)]/10 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-[var(--info)]">{alerts.length} waiting</span><span className="text-xs font-normal text-muted">across {new Set(alerts.map(a => a.slug)).size} {new Set(alerts.map(a => a.slug)).size === 1 ? 'product' : 'products'}</span></summary>
    <p className="mt-2 text-sm text-muted" style={nm}>These customers asked to be emailed. They are notified automatically when you add stock to a sold-out product.</p>

    {many && <div className="mt-3 flex flex-wrap items-center gap-2">
      <input type="search" aria-label="Search back-in-stock requests" placeholder="Search a product or an email" value={q} onChange={e => { setQ(e.target.value); setProductsShown(PRODUCTS_PER_PAGE) }} className={`${fieldClass} min-w-0 flex-1 sm:max-w-xs`} />
      <div role="group" aria-label="Sort requests" className="flex gap-1">
        {([['most', 'Most waiting'], ['newest', 'Newest']] as const).map(([v, n]) => <button key={v} type="button" aria-pressed={sort === v} onClick={() => setSort(v)} className={`min-h-10 rounded-full border px-3.5 text-sm ${sort === v ? 'border-ink bg-ink text-paper' : 'border-line hover:bg-panel'}`}>{n}</button>)}
      </div>
    </div>}

    {groups.length === 0 ? <p className="mt-4 text-sm text-muted" style={nm}>No requests match “{q.trim()}”.</p> : <ul className="mt-3 divide-y divide-line">
      {groups.slice(0, productsShown).map(({ slug, name, all, visible, newest }) => {
        const p = byslug.get(slug)
        const back = p != null && p.availability === 'available' && (p.stock == null || p.stock > 0)
        const isOpen = open.has(slug) || (q.trim() !== '' && visible.length < all.length)
        const shown = requestsShown[slug] ?? REQUESTS_PER_PAGE
        const panelId = `alerts-${slug}`
        return <li key={slug} className="py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button type="button" aria-expanded={isOpen} aria-controls={panelId} onClick={() => toggle(slug)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
              <svg viewBox="0 0 12 12" aria-hidden="true" className={`size-3 shrink-0 text-muted transition-transform ${isOpen ? 'rotate-90' : ''}`}><path d="M4 2.5L7.5 6 4 9.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span className="min-w-0"><span className="block truncate text-sm font-semibold" style={nm}>{name}</span>
                <span className="block text-xs text-muted" style={nm}>{all.length} waiting · latest {fmtDate(newest)}</span></span>
            </button>
            {back ? <span className="rounded-full bg-[var(--warn)]/10 px-2.5 py-0.5 text-xs font-medium text-[var(--warn)]">In stock, not yet emailed</span> : <span className="rounded-full bg-panel px-2.5 py-0.5 text-xs font-medium text-muted">{p ? (p.availability === 'archive' ? 'Archived' : 'Sold out') : 'Removed'}</span>}
          </div>
          {isOpen && <div id={panelId} className="mt-1 mb-2 ml-6 rounded-2xl bg-panel/60 px-4 py-3">
            <ul className="grid gap-1 text-sm" style={nm}>{visible.slice(0, shown).map(a => <li key={a.id} className="flex flex-wrap justify-between gap-x-4 break-all"><span>{a.email}{[a.color, a.size].filter(Boolean).length > 0 && <span className="text-muted"> ({[a.color, a.size].filter(Boolean).join(', ')})</span>}</span><span className="text-muted">{fmtDate(a.createdAt)}</span></li>)}</ul>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {visible.length > shown && <>
                <button type="button" className={btnSmall} onClick={() => setRequestsShown(s => ({ ...s, [slug]: shown + REQUESTS_PER_PAGE }))}>Show {Math.min(REQUESTS_PER_PAGE, visible.length - shown)} more</button>
                <button type="button" className={btnSmall} onClick={() => setRequestsShown(s => ({ ...s, [slug]: visible.length }))}>Show all {visible.length}</button>
              </>}
              <button type="button" className={btnSmall} onClick={() => copyEmails(slug, visible)}>{copied === slug ? 'Copied' : `Copy ${visible.length === 1 ? 'email' : `${visible.length} emails`}`}</button>
              <span className="text-xs text-muted" style={nm}>Showing {Math.min(shown, visible.length)} of {visible.length}</span>
            </div>
          </div>}
        </li>
      })}
    </ul>}
    {groups.length > productsShown && <div className="mt-2 border-t border-line pt-3"><button type="button" className={btnSmall} onClick={() => setProductsShown(n => n + PRODUCTS_PER_PAGE)}>Show {Math.min(PRODUCTS_PER_PAGE, groups.length - productsShown)} more products</button><span className="ml-3 text-xs text-muted" style={nm}>{productsShown} of {products_} products</span></div>}
  </details>
}
