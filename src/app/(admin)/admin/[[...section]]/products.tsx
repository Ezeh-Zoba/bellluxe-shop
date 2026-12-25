'use client'

// Products: searchable list with quick actions, plus the create / edit form.
import { useMemo, useState } from 'react'
import ActionMenu from '@/components/action-menu'
import type { Product } from '@/lib/types'
import { formatMoney, priceFor, type MarketsConfig } from '@/lib/pricing'
import { enabledAbroad } from '@/lib/pricing/parse'
import { DEFAULT_CATEGORIES, money, productStatus, stockState } from '../../_lib/shared'
import { deleteProductAction, patchProductAction } from './actions'
import ProductForm from './product-form'
import { Badge, btnPrimary, Chips, Confirm, DataTable, Empty, FilterSummary, nm, PageHead, SearchBox, Select, Thumb, Toolbar, useAction, SummaryStrip } from './ui'

type Filter = 'all' | 'available' | 'archive' | 'featured' | 'missing'
type Sort = 'newest' | 'name' | 'price-high' | 'price-low' | 'stock-low'
const SORTS = [{ v: 'newest', n: 'Newest first' }, { v: 'name', n: 'Name A to Z' }, { v: 'price-high', n: 'Price: high to low' }, { v: 'price-low', n: 'Price: low to high' }, { v: 'stock-low', n: 'Lowest stock first' }] as { v: Sort; n: string }[]
type FormState = { product: Product | null; template: Product | null }

export default function Products({ products, collections, markets, initialEdit, initialQuery }: {
  products: Product[]; collections: { slug: string; title: string }[]; markets: MarketsConfig; initialEdit?: string; initialQuery?: string
}) {
  const { run, pending } = useAction()
  const [q, setQ] = useState(initialQuery ?? '')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('newest')
  const [form, setForm] = useState<FormState | null>(() => {
    if (initialEdit === 'new') return { product: null, template: null }
    const p = initialEdit ? products.find(x => x.slug === initialEdit) : undefined
    return p ? { product: p, template: null } : null
  })
  const [del, setDel] = useState<Product | null>(null)

  const existingSlugs = useMemo(() => products.map(p => p.slug), [products])
  const knownCategories = useMemo(() => [...new Set(products.flatMap(p => p.categories))].filter(c => !DEFAULT_CATEGORIES.includes(c)), [products])
  // Countries beyond Nigeria that are switched on: each piece for sale needs a price in each of them to show there.
  const abroad = enabledAbroad(markets)
  const missingIn = (p: Product) => (p.availability === 'available' ? abroad.filter(m => !priceFor(p, m, markets)) : [])
  const counts = { missing: abroad.length ? products.filter(p => missingIn(p).length > 0).length : 0, all: products.length, available: products.filter(p => p.availability === 'available').length, archive: products.filter(p => p.availability === 'archive').length, featured: products.filter(p => p.featured).length }
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return products.filter(p => (filter === 'all' || (filter === 'featured' ? p.featured : filter === 'missing' ? missingIn(p).length > 0 : p.availability === filter))
      && (!needle || `${p.name} ${p.reference ?? ''} ${p.slug} ${p.categories.join(' ')}`.toLowerCase().includes(needle)))
      .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'price-high' ? b.price - a.price : sort === 'price-low' ? a.price - b.price
        : sort === 'stock-low' ? (a.stock ?? Infinity) - (b.stock ?? Infinity) : b.date.localeCompare(a.date))
  }, [products, filter, q, sort]) // eslint-disable-line react-hooks/exhaustive-deps

  // Each quick change remembers the old value, so its toast can offer Undo through the same patch action.
  const patch = (p: Product, change: { featured?: boolean; fresh?: boolean; availability?: 'available' | 'archive' }, ok: string) => {
    const back = { ...(change.featured !== undefined && { featured: p.featured }), ...(change.fresh !== undefined && { fresh: p.fresh }), ...(change.availability !== undefined && { availability: p.availability }) }
    return run(() => patchProductAction(p.slug, change), ok, { call: () => patchProductAction(p.slug, back), message: 'Change undone' })
  }

  return <>
    <PageHead title="Products" sub={`${products.length} product${products.length === 1 ? '' : 's'} in the catalogue. Changes show on the store straight away.`}>
      <button type="button" className={btnPrimary} onClick={() => setForm({ product: null, template: null })}>+ Add product</button>
    </PageHead>
    <SummaryStrip items={[
      { label: 'In the catalogue', value: String(products.length) },
      { label: 'On sale', value: String(products.filter(p => p.availability === 'available').length), tone: 'on' },
      { label: 'Sold out', value: String(products.filter(p => p.availability === 'available' && stockState(p.stock) === 'sold-out').length), tone: products.some(p => p.availability === 'available' && stockState(p.stock) === 'sold-out') ? 'warn' : 'off' },
      { label: 'Archived', value: String(products.filter(p => p.availability === 'archive').length) },
    ]} />
    <Toolbar
      tabs={<Chips label="Filter products" value={filter} onChange={setFilter} options={[{ v: 'all', n: 'All', count: counts.all }, { v: 'available', n: 'On sale', count: counts.available }, { v: 'archive', n: 'Archive', count: counts.archive }, { v: 'featured', n: 'Featured', count: counts.featured }, ...(abroad.length ? [{ v: 'missing' as Filter, n: 'Missing a price abroad', count: counts.missing }] : [])]} />}
      search={<SearchBox value={q} onChange={setQ} label="Search products" />}>
      <Select compact label="Sort products" prefix="Sort" value={sort} onChange={setSort} options={SORTS} />
    </Toolbar>
    <FilterSummary shown={shown.length} total={products.length} active={filter !== 'all' || !!q.trim()} onClear={() => { setFilter('all'); setQ('') }} />

    <DataTable head={['Product', 'Price', 'Stock', 'Status', '']} minWidth={600}
      empty={products.length === 0
        ? <Empty title="No products yet" body="Add your first product and it appears on the store as soon as you save." action={<button type="button" className={btnPrimary} onClick={() => setForm({ product: null, template: null })}>+ Add product</button>} />
        : <Empty title="No products match" body="Try a different search or filter." />}
      rows={shown.map(p => {
        const st = stockState(p.stock)
        const archived = p.availability === 'archive'
        // Red only for a real problem: sold out. Low stock is amber, and an archived product's count is just greyed.
        const stockTone = archived ? 'text-muted' : st === 'sold-out' ? 'text-[#d1242a]' : st === 'low' ? 'text-[var(--warn)]' : ''
        const stockCell = st === 'untracked' ? <span className="text-muted">Untracked</span> : <span className={stockTone}>{p.stock}</span>
        const badges = <span className="flex flex-wrap items-center gap-1.5"><Badge>{productStatus(p)}</Badge>{p.featured && <Badge>Featured</Badge>}{p.fresh && <Badge>New</Badge>}</span>
        const menu = <ActionMenu key="a" label={`Actions for ${p.name}`} items={[
          { label: 'Edit product', onSelect: () => setForm({ product: p, template: null }) },
          { label: 'Duplicate', onSelect: () => setForm({ product: null, template: p }) },
          { label: 'View on store', disabled: p.availability === 'archive', onSelect: () => window.open(`/shop/${encodeURIComponent(p.slug)}`, '_blank', 'noopener') },
          { label: p.featured ? 'Remove from featured' : 'Feature on homepage', disabled: pending, onSelect: () => patch(p, { featured: !p.featured }, p.featured ? 'Removed from featured' : 'Featured on the homepage') },
          { label: p.fresh ? 'Remove new arrival tag' : 'Mark as new arrival', disabled: pending, onSelect: () => patch(p, { fresh: !p.fresh }, p.fresh ? 'New arrival tag removed' : 'Marked as a new arrival') },
          { label: p.availability === 'archive' ? 'Put back on sale' : 'Move to archive', disabled: pending, onSelect: () => patch(p, { availability: p.availability === 'archive' ? 'available' : 'archive' }, p.availability === 'archive' ? 'Back on sale' : 'Moved to the archive') },
          { label: 'Delete', danger: true, separatorBefore: true, onSelect: () => setDel(p) },
        ]} />
        return {
          key: p.slug,
          // Phones: thumbnail, name with its edition inline (two products can share a name), price and stock, then one wrapping row of pills.
          mobile: <div className="flex items-start gap-3 py-3 pr-1.5 pl-4">
            <Thumb src={p.photos[0]?.url} />
            <div className="min-w-0 flex-1">
              <button type="button" onClick={() => setForm({ product: p, template: null })} className="line-clamp-2 text-left font-semibold" style={nm}>{p.name}{p.reference && <span className="font-normal text-muted"> · {p.reference}</span>}</button>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-sm" style={nm}><span>{money(p.price)}{p.previousPrice ? <span className="ml-1.5 text-muted line-through">{money(p.previousPrice)}</span> : null}</span><span className="text-muted">·</span><span className="text-muted">{st === 'untracked' ? stockCell : <>Stock {stockCell}</>}</span></p>
              <div className="mt-1.5">{badges}</div>
            </div>
            {menu}
          </div>,
          cells: [
            <div key="n" className="flex items-center gap-3"><Thumb src={p.photos[0]?.url} /><div className="min-w-0 flex-1"><button type="button" onClick={() => setForm({ product: p, template: null })} className="block max-w-full truncate text-left font-semibold underline-offset-4 hover:underline" style={nm}>{p.name}</button><p className="truncate text-muted" style={nm}>{p.reference ?? p.categories.join(', ')}</p></div></div>,
            <span key="p" className="block whitespace-nowrap">{money(p.price)}{p.previousPrice ? <span className="ml-2 text-muted line-through">{money(p.previousPrice)}</span> : null}{abroad.length > 0 && <span className="mt-0.5 block text-xs text-muted" style={nm}>{abroad.map(m => { const x = priceFor(p, m, markets); return `${m} ${x ? formatMoney(x.amount, x.currency) : 'not set'}` }).join(' · ')}</span>}</span>,
            <span key="s">{stockCell}</span>,
            <span key="b" className="flex items-center gap-1.5">{badges}</span>,
            menu,
          ],
        }
      })} />

    {form && <ProductForm product={form.product} template={form.template} collections={collections} existingSlugs={existingSlugs} knownCategories={knownCategories} markets={markets} onClose={() => setForm(null)} />}
    {del && <Confirm danger busy={pending} title="Delete this product?" confirmLabel="Delete product" onCancel={() => setDel(null)}
      body={<>“{del.name}” is removed from the store for good. Past orders keep their own copy of the item, so order history is not affected. To hide it but keep it, move it to the archive instead.</>}
      onConfirm={async () => { const r = await run(() => deleteProductAction(del.slug), 'Product deleted'); if (r?.ok) setDel(null) }} />}
  </>
}
