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
    <div className="mb-4 grid grid-cols-3 gap-3">
      <Stat label="Low stock" value={String(count('low'))} />
      <Stat label="Sold out" value={String(count('sold-out'))} />
      <Stat label="Not counted" value={String(count('untracked'))} hint="Always available" />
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
        return {
          key: p.slug,
          cells: [
            <div key="n" className="flex items-center gap-3"><Thumb src={p.photos[0]?.url} /><div className="min-w-0 flex-1"><p className="truncate font-semibold" style={nm}>{p.name}</p><p className="truncate text-muted" style={nm}>{p.reference ?? p.categories.join(', ')}</p></div></div>,
            <StockCell key="c" product={p} />,
            <span key="s" className="flex flex-wrap gap-1.5"><Badge>{stockState(p.stock) === 'untracked' && p.availability === 'available' ? 'Untracked' : productStatus(p)}</Badge>{(waiting.get(p.slug) ?? 0) > 0 && <span className="inline-flex items-center rounded-full bg-[#2b6cb0]/10 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[#2b6cb0]" style={nm}>{waiting.get(p.slug)} waiting</span>}</span>,
            <ActionMenu key="a" label={`Actions for ${p.name} stock`} items={[
              { label: 'Add 10 units', disabled: !tracked, onSelect: () => run(() => adjustStockAction(p.slug, 10), stockToast('Added 10 units')) },
              { label: 'Add 50 units', disabled: !tracked, onSelect: () => run(() => adjustStockAction(p.slug, 50), stockToast('Added 50 units')) },
              { label: 'Set to zero (sold out)', disabled: !tracked || p.stock === 0, onSelect: () => run(() => setStockAction(p.slug, 0), 'Marked sold out') },
              { label: 'Stop counting stock', disabled: !tracked, onSelect: () => run(() => setStockAction(p.slug, null), 'Stock is no longer counted') },
              { label: 'Notify waiting customers', disabled: (waiting.get(p.slug) ?? 0) === 0 || (p.stock != null && p.stock <= 0), onSelect: () => run(() => notifyWaitingAction(p.slug), r => (r.notified > 0 ? `Notified ${r.notified} customer${r.notified === 1 ? '' : 's'}` : 'Nobody was waiting')) },
              { label: 'Edit product', separatorBefore: true, onSelect: () => router.push(`/admin/products?edit=${encodeURIComponent(p.slug)}`) },
            ]} />,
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
  return <div className="flex items-center gap-1.5">
    <button type="button" aria-label={`Remove one ${p.name}`} disabled={pending || stock <= 0} onClick={() => run(() => adjustStockAction(p.slug, -1))} className="size-9 rounded-full border border-line text-lg leading-none hover:bg-panel disabled:opacity-40">−</button>
    <input inputMode="numeric" aria-label={`Stock for ${p.name}`} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={onEnter} className={`${fieldClass} min-h-9 w-16 text-center ${stock <= LOW_STOCK_THRESHOLD ? 'text-[#d1242a]' : ''}`} />
    <button type="button" aria-label={`Add one ${p.name}`} disabled={pending} onClick={() => run(() => adjustStockAction(p.slug, 1), stockToast('Added one unit'))} className="size-9 rounded-full border border-line text-lg leading-none hover:bg-panel disabled:opacity-40">+</button>
    {dirty && <button type="button" className={btnSmall} disabled={pending} onClick={commit}>Set to {draft.trim() || '…'}</button>}
  </div>
}

/** Back-in-stock requests that have not been emailed yet, grouped by product. */
function AlertsPanel({ alerts, products }: { alerts: StockAlertRow[]; products: Product[] }) {
  const names = new Map(products.map(p => [p.slug, p.name]))
  const groups = new Map<string, StockAlertRow[]>()
  for (const a of alerts) groups.set(a.slug, [...(groups.get(a.slug) ?? []), a])
  const rows = [...groups.entries()].sort((a, b) => b[1].length - a[1].length)
  return <details className="mb-4 rounded-3xl border border-line bg-paper px-5 py-3">
    <summary className="cursor-pointer text-sm font-semibold">Back-in-stock requests <span className="ml-1 rounded-full bg-[#2b6cb0]/10 px-2.5 py-0.5 text-xs font-medium text-[#2b6cb0]">{alerts.length} waiting</span></summary>
    <p className="mt-2 text-sm text-muted" style={nm}>These customers asked to be emailed. They are notified automatically when you add stock to a sold-out product.</p>
    <ul className="mt-3 divide-y divide-line">{rows.map(([slug, list]) => <li key={slug} className="py-3">
      <p className="text-sm font-semibold" style={nm}>{names.get(slug) ?? slug} <span className="font-normal text-muted">· {list.length} waiting</span></p>
      <ul className="mt-1 grid gap-0.5 text-sm text-muted" style={nm}>{list.slice(0, 8).map(a => <li key={a.id} className="break-all">{a.email}{[a.color, a.size].filter(Boolean).length > 0 && ` (${[a.color, a.size].filter(Boolean).join(', ')})`} · {fmtDate(a.createdAt)}</li>)}
        {list.length > 8 && <li>and {list.length - 8} more</li>}</ul>
    </li>)}</ul>
  </details>
}
