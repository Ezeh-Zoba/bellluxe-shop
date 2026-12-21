'use client'

// Admin dashboard (visual preview). All numbers are SAMPLE data.
// No authentication yet: do not deploy publicly with real data until auth + roles exist.
import Link from 'next/link'
import { useMemo, useState } from 'react'
import type { Item } from '@/lib/seed-data'

import { sections } from "./sections"
const cash = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const kicker = 'text-xs font-semibold uppercase tracking-[.2em] text-muted'
const btn = 'inline-flex min-h-10 items-center justify-center border border-line px-4 text-sm font-semibold hover:bg-panel'
const btnPrimary = 'inline-flex min-h-10 items-center justify-center bg-ink px-4 text-sm font-semibold text-paper hover:bg-muted'

const orders = [
  { id: 'BLX-1048', customer: 'A. Johnson', date: '2026-12-19', total: 129.99, status: 'Pending' },
  { id: 'BLX-1047', customer: 'K. Adeyemi', date: '2026-12-18', total: 175.0, status: 'Paid' },
  { id: 'BLX-1046', customer: 'M. Rossi', date: '2026-12-17', total: 249.98, status: 'Processing' },
  { id: 'BLX-1045', customer: 'T. Okafor', date: '2026-12-16', total: 55.0, status: 'Shipped' },
  { id: 'BLX-1042', customer: 'S. Lee', date: '2026-12-14', total: 249.98, status: 'Delivered' },
  { id: 'BLX-1039', customer: 'J. Brown', date: '2026-12-11', total: 119.99, status: 'Refunded' },
  { id: 'BLX-1036', customer: 'D. Smith', date: '2026-12-09', total: 40.0, status: 'Cancelled' },
]
const customers = [
  { name: 'A. Johnson', email: 'a.johnson@example.com', orders: 3, spent: 389.97, segment: 'Returning' },
  { name: 'K. Adeyemi', email: 'k.adeyemi@example.com', orders: 1, spent: 175.0, segment: 'New' },
  { name: 'M. Rossi', email: 'm.rossi@example.com', orders: 5, spent: 704.95, segment: 'VIP' },
  { name: 'S. Lee', email: 's.lee@example.com', orders: 2, spent: 369.97, segment: 'Returning' },
]
const statusOptions = ['Pending', 'Processing', 'Paid', 'Shipped', 'Delivered', 'Cancelled', 'Refunded']
const trend = [38, 52, 41, 67, 59, 83, 74, 96, 88, 112, 101, 130]

function Bars({ data, label }: { data: number[]; label: string }) {
  const max = Math.max(...data)
  return <div role="img" aria-label={label} className="flex h-40 items-end gap-1.5">{data.map((v, i) => <div key={i} title={String(v)} style={{ height: `${(v / max) * 100}%` }} className="flex-1 bg-ink/80" />)}</div>
}
function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="border border-line bg-paper p-4"><p className={kicker}>{label}</p><p className="mt-2 font-editorial text-3xl">{value}</p>{note && <p className="mt-1 text-xs text-muted">{note}</p>}</div>
}
function Table({ head, rows }: { head: string[]; rows: (string | number | React.ReactNode)[][] }) {
  return <div className="overflow-x-auto border border-line"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-panel"><tr>{head.map(h => <th key={h} scope="col" className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead><tbody className="divide-y divide-line">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}</tr>)}</tbody></table></div>
}
const Badge = ({ children }: { children: React.ReactNode }) => <span className="inline-block border border-line px-2 py-0.5 text-xs font-semibold">{children}</span>

export default function AdminApp({ section, products }: { section: string; products: Item[] }) {
  const [range, setRange] = useState('30')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('All')
  const [dark, setDark] = useState(false)
  const [menu, setMenu] = useState(false)
  const current = sections.find(s => s.slug === section)!
  const shownOrders = useMemo(() => orders.filter(o => (filter === 'All' || o.status === filter) && `${o.id} ${o.customer}`.toLowerCase().includes(q.toLowerCase())), [q, filter])
  const revenue = orders.filter(o => !['Cancelled', 'Refunded'].includes(o.status)).reduce((n, o) => n + o.total, 0)

  return <div data-theme={dark ? 'dark' : 'light'} className="min-h-screen bg-paper font-sans text-ink">
    <div className="bg-[#1b1a17] px-4 py-2 text-center text-xs font-semibold tracking-wider text-[#faf7ee]">ADMIN PREVIEW — SAMPLE DATA · NO LOGIN YET</div>
    <div className="lg:grid lg:grid-cols-[240px_1fr]">
      <aside className={`${menu ? 'block' : 'hidden'} border-b border-line bg-panel p-5 lg:sticky lg:top-0 lg:block lg:h-screen lg:border-r lg:border-b-0`}>
        <Link href="/" className="font-editorial text-2xl font-bold tracking-tight">BELLUXE<span className="block text-[10px] tracking-[.35em]">ADMIN</span></Link>
        <nav aria-label="Admin" className="mt-6 grid gap-1">{sections.map(s => <Link key={s.slug} href={`/admin${s.slug ? `/${s.slug}` : ''}`} onClick={() => setMenu(false)} aria-current={s.slug === section ? 'page' : undefined} className={`flex min-h-10 items-center px-3 text-sm ${s.slug === section ? 'bg-ink font-semibold text-paper' : 'hover:bg-paper'}`}>{s.name}</Link>)}</nav>
        <div className="mt-6 border-t border-line pt-4 text-xs text-muted"><p className="font-semibold text-ink">Roles (planned)</p><p>Super Admin · Store Manager · Inventory Manager · Order Manager</p></div>
        <button className={`${btn} mt-4 w-full`} onClick={() => setDark(!dark)}>{dark ? 'Light' : 'Dark'} mode</button>
      </aside>
      <main className="min-w-0 p-5 sm:p-8">
        <div className="flex items-center justify-between gap-3"><div><p className={kicker}>Belluxe Studios</p><h1 className="font-editorial text-4xl">{current.name}</h1></div><button className={`${btn} lg:hidden`} aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</button></div>

        {section === '' && <div className="mt-6 grid gap-6">
          <div className="flex flex-wrap items-center gap-2"><label className="text-sm" htmlFor="range">Period</label><select id="range" value={range} onChange={e => setRange(e.target.value)} className="min-h-10 border border-line bg-paper px-3 text-sm">{[['1', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['c', 'Custom range']].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Total revenue" value={cash(revenue)} /><Stat label="Total orders" value={String(orders.length)} /><Stat label="Pending orders" value={String(orders.filter(o => o.status === 'Pending').length)} /><Stat label="Completed" value={String(orders.filter(o => o.status === 'Delivered').length)} /><Stat label="Products sold" value="14" /><Stat label="Low stock" value="0" note="Stock not tracked yet" /><Stat label="Customers" value={String(customers.length)} /><Stat label="Conversion" value="2.4%" /></div>
          <div className="border border-line p-4"><p className={kicker}>Revenue trend (sample)</p><div className="mt-4"><Bars data={trend} label="Revenue by period, sample data" /></div></div>
          <div><p className={`${kicker} mb-2`}>Recent orders</p><Table head={['Order', 'Customer', 'Total', 'Status']} rows={orders.slice(0, 5).map(o => [o.id, o.customer, cash(o.total), <Badge key={o.id}>{o.status}</Badge>])} /></div>
        </div>}

        {section === 'products' && <div className="mt-6 grid gap-4">
          <div className="flex flex-wrap gap-2"><button className={btnPrimary}>Add product</button><button className={btn}>Duplicate</button><button className={btn}>Archive</button></div>
          <Table head={['Product', 'SKU', 'Price', 'Category', 'Status', 'Featured']} rows={products.map(p => [<span key={p.slug} className="font-semibold">{p.name}{p.reference ? ` · ${p.reference}` : ''}</span>, <span key="s" className="text-muted">Not set</span>, cash(p.price), p.categories.join(', '), <Badge key="b">{p.availability === 'available' ? 'In stock' : 'Archive'}</Badge>, p.featured ? 'Yes' : '—'])} />
          <p className="text-sm text-muted">Editing, image upload, variants and SKUs arrive with the backend. This is the layout.</p>
        </div>}

        {section === 'orders' && <div className="mt-6 grid gap-4">
          <div className="flex flex-wrap gap-2"><input aria-label="Search orders" placeholder="Search orders…" value={q} onChange={e => setQ(e.target.value)} className="min-h-10 border border-line bg-paper px-3 text-sm" /><select aria-label="Filter by status" value={filter} onChange={e => setFilter(e.target.value)} className="min-h-10 border border-line bg-paper px-3 text-sm">{['All', ...statusOptions].map(s => <option key={s}>{s}</option>)}</select></div>
          <Table head={['Order', 'Customer', 'Date', 'Total', 'Status', 'Actions']} rows={shownOrders.map(o => [o.id, o.customer, o.date, cash(o.total), <Badge key="b">{o.status}</Badge>, <span key="a" className="flex gap-2 text-xs underline"><button>Confirm payment</button><button>Add tracking</button></span>])} />
          {!shownOrders.length && <p className="text-sm text-muted">No orders match.</p>}
        </div>}

        {section === 'inventory' && <div className="mt-6 grid gap-4"><Table head={['Product', 'Variants', 'Stock', 'Alert']} rows={products.filter(p => p.availability === 'available').map(p => [p.name, p.variants.map(v => v.color ?? 'Default').join(', '), <span key="s" className="text-muted">Not tracked</span>, 'Set threshold'])} /><p className="text-sm text-muted">Variant-level quantities, history and low-stock alerts will populate once stock is connected.</p></div>}

        {section === 'customers' && <div className="mt-6"><Table head={['Name', 'Email', 'Orders', 'Spent', 'Segment']} rows={customers.map(c => [c.name, c.email, c.orders, cash(c.spent), <Badge key="b">{c.segment}</Badge>])} /></div>}

        {section === 'collections' && <div className="mt-6 grid gap-4"><button className={`${btnPrimary} w-fit`}>New collection</button><Table head={['Collection', 'Products']} rows={[['Studio Essentials', products.filter(p => p.collection === 'studio-essentials').length], ['Headwear', products.filter(p => p.collection === 'headwear').length]]} /></div>}

        {section === 'analytics' && <div className="mt-6 grid gap-4 lg:grid-cols-2"><div className="border border-line p-4"><p className={kicker}>Orders per week (sample)</p><div className="mt-4"><Bars data={[4, 7, 5, 9, 12, 8, 14, 11]} label="Orders per week, sample data" /></div></div><div className="border border-line p-4"><p className={kicker}>Sessions (sample)</p><div className="mt-4"><Bars data={[320, 410, 380, 520, 610, 560, 700, 640]} label="Sessions, sample data" /></div></div></div>}

        {section === 'settings' && <div className="mt-6 grid max-w-2xl gap-4">{[['Payment provider', 'Not connected'], ['Shipping rules', 'Placeholder: $12 standard, free over $150'], ['Tax', 'Not configured'], ['Currency', 'USD'], ['Notifications', 'Off'], ['Account permissions', 'Roles planned']].map(([k, v]) => <div key={k} className="flex items-center justify-between border border-line p-4 text-sm"><span className="font-semibold">{k}</span><span className="text-muted">{v}</span></div>)}</div>}
      </main>
    </div>
  </div>
}
