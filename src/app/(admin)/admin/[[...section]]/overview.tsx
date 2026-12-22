'use client'

// Overview: sales summary, 30-day revenue, order status mix, top products, low stock and recent orders.
// All numbers come from getDashboardStats() on the server; this file only draws them.
import Link from 'next/link'
import { useState } from 'react'
import { dayLabel, hourInStore, LOW_STOCK_THRESHOLD, money, ORDER_STATUSES, statusLabel, type DashboardStats, type RecentOrder, fmtDate } from '../../_lib/shared'
import { Avatar, Badge, btn, btnPrimary, Card, Chips, Empty, nm, PageHead, Stat, TONES } from './ui'

const PERIODS = [{ v: 'today', n: 'Today' }, { v: 'week', n: 'This week' }, { v: 'month', n: 'This month' }, { v: 'all', n: 'All time' }] as const
type Period = (typeof PERIODS)[number]['v']

export default function Overview({ stats, recent, drafts, nowIso }: { stats: DashboardStats; recent: RecentOrder[]; drafts: number; nowIso: string }) {
  const [period, setPeriod] = useState<Period>('month')
  const hour = hourInStore(nowIso)
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const toPack = stats.byStatus.paid ?? 0
  const label = PERIODS.find(p => p.v === period)?.n.toLowerCase() ?? ''

  return <>
    <PageHead title={greeting} sub="Here is how the store is doing.">
      <Link href="/admin/products?edit=new" className={btn}>Add product</Link><Link href="/admin/newsletter" className={btnPrimary}>New email blast</Link>
    </PageHead>

    <div className="mb-4 grid gap-2 sm:grid-cols-3">{[
      ['Orders to pack', toPack > 0 ? `${toPack} paid and waiting` : 'All caught up', '/admin/orders?status=paid'],
      ['Restock items', stats.lowStock.length > 0 ? `${stats.lowStock.length} low or sold out` : 'Stock looks good', '/admin/inventory'],
      ['Write newsletter', drafts > 0 ? `${drafts} draft${drafts === 1 ? '' : 's'} saved` : 'No drafts yet', '/admin/newsletter'],
    ].map(([t, d, h]) => <Link key={t} href={h} className="group flex items-center justify-between gap-3 rounded-2xl bg-panel px-5 py-4 transition-colors hover:bg-ink hover:text-paper"><span><span className="block font-semibold" style={nm}>{t}</span><span className="text-sm opacity-70" style={nm}>{d}</span></span><span aria-hidden="true" className="text-xl transition-transform group-hover:translate-x-1">→</span></Link>)}</div>

    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="font-editorial text-2xl">Sales</h2><Chips label="Period" value={period} onChange={setPeriod} options={PERIODS.map(p => ({ v: p.v, n: p.n }))} /></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <Stat label={`Revenue, ${label}`} value={money(stats.revenue[period])} />
      <Stat label={`Orders, ${label}`} value={stats.orders[period].toLocaleString('en-US')} />
    </div>
    <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat compact label="Average order" value={money(stats.aov)} hint="Across paid orders" />
      <Stat compact label="Subscribers" value={stats.subscribers.toLocaleString('en-US')} hint="Active on the list" />
      <Stat compact label="New customers" value={stats.newCustomers.toLocaleString('en-US')} hint="Last 30 days" />
      <Stat compact label="Revenue, all time" value={money(stats.revenue.all)} hint={`${stats.orders.all.toLocaleString('en-US')} orders`} />
    </div>

    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card className="p-5 sm:p-6"><h2 className="font-editorial text-2xl">Revenue, last 30 days</h2><div className="mt-4"><RevenueBars daily={stats.daily} /></div></Card>
      <Card className="p-5 sm:p-6"><h2 className="font-editorial text-2xl">Orders by status</h2><div className="mt-4"><StatusMix byStatus={stats.byStatus} /></div></Card>
    </div>

    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
      <Card className="min-w-0 p-5 sm:p-6"><h2 className="font-editorial text-2xl">Top products</h2>
        {stats.topProducts.length === 0 ? <Empty title="No sales yet" body="Best sellers appear here once orders are paid." /> :
          <ol className="mt-3 divide-y divide-line">{stats.topProducts.map((p, i) => <li key={p.slug} className="flex items-center gap-3 py-3">
            <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-panel text-xs">{i + 1}</span>
            <div className="min-w-0 flex-1"><Link href={`/admin/products?edit=${encodeURIComponent(p.slug)}`} className="block truncate font-semibold underline-offset-4 hover:underline" style={nm}>{p.name}</Link><p className="text-sm text-muted" style={nm}>{p.units} unit{p.units === 1 ? '' : 's'} sold</p></div>
            <span className="text-sm">{money(p.revenue)}</span></li>)}</ol>}
      </Card>
      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><h2 className="font-editorial text-2xl">Low stock</h2><Link href="/admin/inventory" className="text-sm underline underline-offset-4">Open inventory</Link></div>
        {stats.lowStock.length === 0 ? <Empty title="Stock looks good" body={`Nothing is at ${LOW_STOCK_THRESHOLD} units or fewer.`} /> :
          <ul className="mt-3 divide-y divide-line">{stats.lowStock.map(p => <li key={p.slug} className="flex items-center gap-3 py-3">
            <span className="min-w-0 flex-1 truncate font-semibold" style={nm}>{p.name}</span>
            <Badge>{p.stock <= 0 ? 'Sold out' : 'Low stock'}</Badge><span className="w-16 text-right text-sm text-muted">{p.stock <= 0 ? '0 left' : `${p.stock} left`}</span></li>)}</ul>}
      </Card>
    </div>

    <Card className="mt-4 overflow-hidden"><div className="flex items-center justify-between px-5 py-4 sm:px-6"><h2 className="font-editorial text-2xl">Recent orders</h2><Link href="/admin/orders" className="text-sm underline underline-offset-4">View all</Link></div>
      {recent.length === 0 ? <div className="border-t border-line"><Empty title="No orders yet" body="Orders show up here as soon as a customer starts checking out." /></div> :
        <ul className="divide-y divide-line border-t border-line">{recent.map(o => <li key={o.id}><Link href={`/admin/orders?open=${encodeURIComponent(o.id)}`} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-panel/60 sm:px-6">
          <Avatar name={o.name} /><div className="min-w-0 flex-1"><p className="truncate font-semibold" style={nm}>{o.name}</p><p className="truncate text-sm text-muted" style={nm}>{o.id} · {fmtDate(o.createdAt)} · {o.summary}</p></div>
          <span className="hidden text-sm sm:block">{money(o.total)}</span><Badge>{statusLabel(o.status)}</Badge></Link></li>)}</ul>}
    </Card>
  </>
}

/* ---------- 30 day revenue ---------- */
function RevenueBars({ daily }: { daily: DashboardStats['daily'] }) {
  const [active, setActive] = useState<number | null>(null)
  if (daily.length === 0) return <Empty title="No sales data yet" body="Daily revenue is charted here once orders are paid." />
  const max = Math.max(0, ...daily.map(d => d.revenue))
  const total = daily.reduce((n, d) => n + d.revenue, 0)
  const orders = daily.reduce((n, d) => n + d.orders, 0)
  const i = active ?? daily.length - 1
  const cur = daily[i]
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (k) { e.preventDefault(); setActive(Math.min(daily.length - 1, Math.max(0, i + k))) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(daily.length - 1) }
    else if (e.key === 'Escape') setActive(null)
  }
  return <figure>
    <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2 text-sm" style={nm}>
      <span aria-live="polite"><b>{dayLabel(cur.date)}</b> · {money(cur.revenue)} · {cur.orders} order{cur.orders === 1 ? '' : 's'}</span>
      <span className="text-muted">{total > 0 ? `${money(total)} from ${orders} order${orders === 1 ? '' : 's'}` : 'No sales in this period'}</span>
    </figcaption>
    <div tabIndex={0} role="group" aria-label="Daily revenue chart. Use the left and right arrow keys to move between days." onKeyDown={onKey} onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}
      className="flex h-44 items-end gap-[3px] rounded-xl outline-offset-4">
      {daily.map((d, n) => <div key={d.date} onPointerEnter={() => setActive(n)} onPointerDown={() => setActive(n)} className="flex h-full min-w-0 flex-1 items-end">
        <div className="w-full rounded-t-[3px] transition-colors" style={{ height: `${d.revenue > 0 && max > 0 ? Math.max(4, (d.revenue / max) * 100) : 1.5}%`, background: d.revenue === 0 ? 'var(--line)' : n === i ? '#d1242a' : 'color-mix(in srgb, #d1242a 55%, transparent)' }} /></div>)}
    </div>
    <div className="mt-2 flex justify-between text-xs text-muted" aria-hidden="true"><span>{dayLabel(daily[0].date)}</span><span>{dayLabel(daily[daily.length - 1].date)}</span></div>
    <table className="sr-only"><caption>Revenue and orders per day</caption><thead><tr><th scope="col">Day</th><th scope="col">Revenue</th><th scope="col">Orders</th></tr></thead>
      <tbody>{daily.map(d => <tr key={d.date}><th scope="row">{dayLabel(d.date)}</th><td>{money(d.revenue)}</td><td>{d.orders}</td></tr>)}</tbody></table>
  </figure>
}

/* ---------- status mix ---------- */
function StatusMix({ byStatus }: { byStatus: DashboardStats['byStatus'] }) {
  const total = ORDER_STATUSES.reduce((n, s) => n + (byStatus[s] ?? 0), 0)
  if (total === 0) return <Empty title="No orders yet" body="The status mix appears with your first order." />
  return <ul className="grid gap-1">{ORDER_STATUSES.map(s => {
    const n = byStatus[s] ?? 0
    const tone = TONES[statusLabel(s)] ?? '#718096'
    return <li key={s}><Link href={`/admin/orders?status=${s}`} className="grid gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-panel">
      <span className="flex items-center justify-between text-sm"><Badge>{statusLabel(s)}</Badge><span>{n}</span></span>
      <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full" style={{ width: `${(n / total) * 100}%`, background: tone }} /></span></Link></li>
  })}</ul>
}
