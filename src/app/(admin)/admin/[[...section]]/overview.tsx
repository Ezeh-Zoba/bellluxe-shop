'use client'

// Overview: what needs attention today, a sales summary, 30-day revenue, order status mix, top products, low stock and recent orders.
// All numbers come from getDashboardStats() on the server; this file only draws them.
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { dayLabel, hourInStore, LOW_STOCK_THRESHOLD, money, ORDER_STATUSES, statusLabel, type DashboardStats, type RecentOrder, fmtDate } from '../../_lib/shared'
import { Avatar, Badge, btn, btnPrimary, Card, Chips, Empty, nm, PageHead, TONES } from './ui'

const PERIODS = [{ v: 'today', n: 'Today' }, { v: 'week', n: 'This week' }, { v: 'month', n: 'This month' }, { v: 'all', n: 'All time' }] as const
type Period = (typeof PERIODS)[number]['v']
const PERIOD_NOTE: Record<Period, string> = { today: 'today', week: 'the last 7 days', month: 'the last 30 days', all: 'since the first sale' }
const VS: Record<Exclude<Period, 'all'>, string> = { today: 'yesterday', week: 'the 7 days before', month: 'the 30 days before' }
const ATTENTION = '#b7791f'

/** Compact amounts for chart axes: ₦850, ₦12k, ₦1.4M. */
const short = (n: number) => (n >= 1_000_000 ? `₦${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M` : n >= 1_000 ? `₦${Math.round(n / 1_000)}k` : `₦${Math.round(n)}`)
const sum = (rows: { revenue: number }[]) => rows.reduce((n, d) => n + d.revenue, 0)

type OverviewStats = DashboardStats & { prevMonthRevenue?: number }

export default function Overview({ stats, recent, drafts, unread, unpaid, editions, nowIso }: {
  stats: OverviewStats; recent: RecentOrder[]; drafts: number; unread: number; unpaid: number; editions: Record<string, string>; nowIso: string
}) {
  const [period, setPeriod] = useState<Period>('month')
  const hour = hourInStore(nowIso)
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const toPack = stats.byStatus.paid ?? 0
  const label = PERIODS.find(p => p.v === period)?.n.toLowerCase() ?? ''

  // Change against the period just before, worked out from the daily series (and the server's previous-30-days total).
  const d = stats.daily
  const prev = period === 'today' ? (d.length > 1 ? d[d.length - 2].revenue : undefined)
    : period === 'week' ? (d.length >= 14 ? sum(d.slice(-14, -7)) : undefined)
    : period === 'month' ? stats.prevMonthRevenue : undefined
  const cur = stats.revenue[period]
  let change: { text: string; tone: string } | undefined
  if (period !== 'all' && prev !== undefined) {
    if (prev > 0) { const pct = Math.round(((cur - prev) / prev) * 100); change = { text: `${pct > 0 ? '▲' : pct < 0 ? '▼' : '='} ${Math.abs(pct)}% vs ${VS[period]}`, tone: pct >= 0 ? '#2f855a' : ATTENTION } }
    else if (cur > 0) change = { text: `No sales ${period === 'today' ? 'yesterday' : `in ${VS[period]}`}`, tone: '' }
  }
  const showAllTime = stats.revenue.all !== cur

  const tiles: Tile[] = [
    { t: 'Orders to pack', n: toPack, sub: 'Paid, ready to pack', href: '/admin/orders?status=paid' },
    { t: 'Unpaid orders', n: unpaid, sub: 'Waiting for payment', href: '/admin/orders?status=pending' },
    { t: 'Unread messages', n: unread, sub: 'From customers', href: '/admin/messages' },
    { t: 'Restock items', n: stats.lowStock.length, sub: 'Low or sold out', href: '/admin/inventory' },
    { t: 'Newsletter drafts', n: drafts, sub: 'Ready to finish', href: '/admin/newsletter', zero: 'No drafts' },
  ]

  return <>
    <PageHead icon="home" title={greeting} sub="Here is what needs you today, and how the store is doing.">
      <Link href="/admin/products?edit=new" className={btn}>Add product</Link><Link href="/admin/newsletter" className={btnPrimary}>New email blast</Link>
    </PageHead>

    <section aria-label="Needs your attention" className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{tiles.map(t => <ActionTile key={t.t} {...t} />)}</section>

    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="font-editorial text-2xl">Sales</h2><Chips label="Period" value={period} onChange={setPeriod} options={PERIODS.map(p => ({ v: p.v, n: p.n }))} /></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <Kpi big label={`Revenue, ${label}`} value={money(cur)} hint={change?.text ?? `Paid orders, ${PERIOD_NOTE[period]}`} hintColor={change?.tone} />
      <Kpi big label={`Orders, ${label}`} value={stats.orders[period].toLocaleString('en-US')} hint={`Paid orders, ${PERIOD_NOTE[period]}`} />
    </div>
    <div className={`mt-3 grid grid-cols-2 gap-3 max-lg:[&>*:last-child:nth-child(odd)]:col-span-2 ${showAllTime ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
      <Kpi label="Avg order" value={money(stats.aov)} hint="Per paid order" />
      <Kpi label="Subscribers" value={stats.subscribers.toLocaleString('en-US')} hint="Active on the list" />
      <Kpi label="New customers" value={stats.newCustomers.toLocaleString('en-US')} hint="Last 30 days" />
      {showAllTime && <Kpi label="All-time revenue" value={money(stats.revenue.all)} hint={`${stats.orders.all.toLocaleString('en-US')} paid orders`} />}
    </div>

    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card accent className="flex min-w-0 flex-col p-5 sm:p-6"><h2 className="font-editorial text-2xl">Revenue, last 30 days</h2><div className="mt-4 flex flex-1 flex-col"><RevenueBars daily={stats.daily} /></div></Card>
      <Card accent className="p-5 sm:p-6"><h2 className="font-editorial text-2xl">Orders by status</h2><div className="mt-4"><StatusMix byStatus={stats.byStatus} /></div></Card>
    </div>

    <div className={`mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 ${stats.lowStock.length > 0 ? 'lg:grid-cols-2' : ''}`}>
      <Card accent className="min-w-0 p-5 sm:p-6"><h2 className="font-editorial text-2xl">Top products</h2>
        {stats.topProducts.length === 0 ? <Empty title="No sales yet" body="Best sellers appear here once orders are paid." /> :
          <ol className="mt-3 divide-y divide-line">{stats.topProducts.map((p, i) => <li key={p.slug} className="flex items-center gap-3 py-3">
            <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-panel text-xs">{i + 1}</span>
            <div className="min-w-0 flex-1"><Link href={`/admin/products?edit=${encodeURIComponent(p.slug)}`} className="block truncate font-semibold underline-offset-4 hover:underline" style={nm}>{p.name}</Link><p className="text-sm text-muted" style={nm}>{editions[p.slug] ? `${editions[p.slug]} · ` : ''}{p.units} unit{p.units === 1 ? '' : 's'} sold</p></div>
            <span className="text-sm">{money(p.revenue)}</span></li>)}</ol>}
      </Card>
      {stats.lowStock.length > 0 && <Card accent className="min-w-0 p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><h2 className="font-editorial text-2xl">Low stock</h2><Link href="/admin/inventory" className="text-sm underline underline-offset-4">Open inventory</Link></div>
        <ul className="mt-2 divide-y divide-line">{stats.lowStock.map(p => <li key={p.slug} className="flex items-center gap-3 py-2.5">
          <span className="min-w-0 flex-1 font-semibold" style={nm}>{p.name}{editions[p.slug] && <span className="block text-sm font-normal text-muted">{editions[p.slug]}</span>}</span>
          <span className="flex shrink-0 flex-col items-end gap-1"><Badge>{p.stock <= 0 ? 'Sold out' : 'Low stock'}</Badge><span className="text-xs text-muted" style={nm}>{p.stock <= 0 ? '0 left' : `${p.stock} left`}</span></span></li>)}</ul>
        <p className="mt-2 text-xs text-muted" style={nm}>Flagged at {LOW_STOCK_THRESHOLD} units or fewer.</p>
      </Card>}
    </div>

    <Card accent className="mt-4 overflow-hidden"><div className="flex items-center justify-between px-5 py-4 sm:px-6"><h2 className="font-editorial text-2xl">Recent orders</h2><Link href="/admin/orders" className="text-sm underline underline-offset-4">View all</Link></div>
      {recent.length === 0 ? <div className="border-t border-line"><Empty title="No orders yet" body="Orders show up here as soon as a customer starts checking out." /></div> :
        <ul className="divide-y divide-line border-t border-line">{recent.map(o => <li key={o.id}><Link href={`/admin/orders?open=${encodeURIComponent(o.id)}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-panel/60 sm:gap-4 sm:px-6">
          <Avatar name={o.name} />
          <div className="min-w-0 flex-1"><p className="truncate font-semibold" style={nm}>{o.name}</p><p className="text-sm text-muted" style={nm}><span className="mr-2 whitespace-nowrap">{o.id}</span><span className="whitespace-nowrap">{fmtDate(o.createdAt)}</span></p><p className="truncate text-sm text-muted" style={nm}>{o.summary}</p></div>
          <div className="flex shrink-0 flex-col items-end gap-1.5"><span className="text-sm font-semibold sm:font-normal">{money(o.total)}</span><Badge>{statusLabel(o.status)}</Badge></div></Link></li>)}</ul>}
    </Card>
  </>
}

/* ---------- needs attention ---------- */
type Tile = { t: string; n: number; sub: string; href: string; zero?: string }
function ActionTile({ t, n, sub, href, zero }: Tile) {
  const hot = n > 0
  return <Link href={href} className="group flex min-h-[7.5rem] flex-col justify-between gap-3 rounded-2xl bg-panel p-4 ring-1 ring-transparent transition hover:ring-ink max-sm:last:col-span-2"
    style={hot ? { background: `color-mix(in srgb, ${ATTENTION} 13%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${ATTENTION} 30%, transparent)` } : undefined}>
    <span className="flex items-start justify-between gap-2 text-sm font-semibold" style={nm}>{t}<span aria-hidden="true" className="text-muted transition-transform group-hover:translate-x-0.5">→</span></span>
    {hot
      ? <span><span className="block font-editorial text-4xl leading-none" style={{ color: ATTENTION }}>{n}</span><span className="mt-1.5 block text-xs text-muted" style={nm}>{sub}</span></span>
      : <span><span className="flex items-center gap-1.5 font-editorial text-base leading-none whitespace-nowrap text-muted sm:text-lg">{!zero && <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#2f855a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>}{zero ?? 'All clear'}</span><span className="mt-1.5 block text-xs text-muted" style={nm}>{sub}</span></span>}
  </Link>
}

function Kpi({ label, value, hint, hintColor, big }: { label: string; value: string; hint: string; hintColor?: string; big?: boolean }) {
  return <Card className={`flex min-w-0 flex-col justify-between ${big ? 'p-5' : 'p-4 sm:p-5'}`}>
    <p className="truncate text-xs uppercase tracking-wider text-muted">{label}</p>
    <div><p className={`mt-2 font-editorial ${big ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-[1.7rem]'}`}>{value}</p>
      <p className="mt-1 truncate text-sm text-muted" style={{ ...nm, ...(hintColor ? { color: hintColor } : null) }}>{hint}</p></div>
  </Card>
}

/* ---------- 30 day revenue ---------- */
function RevenueBars({ daily }: { daily: DashboardStats['daily'] }) {
  const [active, setActive] = useState<number | null>(null)
  if (daily.length === 0) return <Empty title="No sales data yet" body="Daily revenue is charted here once orders are paid." />
  const max = Math.max(0, ...daily.map(d => d.revenue))
  const total = daily.reduce((n, d) => n + d.revenue, 0)
  const orders = daily.reduce((n, d) => n + d.orders, 0)
  const last = daily.length - 1
  const i = active ?? last
  const cur = daily[i]
  const peak = daily.reduce((b, d) => (d.revenue > b.revenue ? d : b), daily[0])
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (k) { e.preventDefault(); setActive(Math.min(last, Math.max(0, i + k))) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(last) }
    else if (e.key === 'Escape') setActive(null)
  }
  const pct = (v: number) => (v > 0 && max > 0 ? Math.max(3, (v / max) * 100) : 0)
  const ticks = max > 0 ? [max, max / 2, 0] : [0]
  return <figure className="flex flex-1 flex-col">
    <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm" style={nm}>
      <span aria-live="polite"><b>{dayLabel(cur.date)}</b> · {money(cur.revenue)} · {cur.orders} order{cur.orders === 1 ? '' : 's'}</span>
      <span className="text-muted">{total > 0 ? `${money(total)} from ${orders} order${orders === 1 ? '' : 's'}` : 'No sales in this period'}</span>
    </figcaption>
    <div className="flex min-h-44 flex-1 gap-2 pt-7">
      <div aria-hidden="true" className="relative w-11 shrink-0 text-right text-[11px] text-muted sm:w-12">
        {ticks.map((v, n) => <span key={n} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${(n / Math.max(1, ticks.length - 1)) * 100}%` }}>{short(v)}</span>)}
      </div>
      <div tabIndex={0} role="group" aria-label="Daily revenue chart. Use the left and right arrow keys to move between days." onKeyDown={onKey} onBlur={() => setActive(null)} onPointerLeave={e => { if (e.pointerType === 'mouse') setActive(null) }}
        className="relative min-w-0 flex-1 rounded-md outline-offset-4">
        {ticks.map((_, n) => <span key={n} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-line" style={{ top: `${(n / Math.max(1, ticks.length - 1)) * 100}%`, borderStyle: n === ticks.length - 1 ? 'solid' : 'dashed' }} />)}
        <div className="relative flex h-full items-end gap-[3px]">
          {daily.map((d, n) => <div key={d.date} onPointerEnter={() => setActive(n)} onPointerDown={() => setActive(n)} className="relative flex h-full min-w-0 flex-1 items-end">
            <div className="w-full rounded-t-[3px] transition-colors" style={{ height: `${pct(d.revenue) || 1.5}%`, background: d.revenue === 0 ? 'var(--line)' : n === last ? 'var(--ink)' : n === active ? 'color-mix(in srgb, var(--ink) 65%, transparent)' : 'color-mix(in srgb, var(--ink) 30%, transparent)' }} /></div>)}
        </div>
        {active !== null && <div aria-hidden="true" className="pointer-events-none absolute z-10 rounded-lg bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-paper shadow-lg" style={{ ...nm, bottom: `calc(${pct(cur.revenue)}% + 8px)`, left: `${((i + 0.5) / daily.length) * 100}%`, transform: `translateX(${i < 5 ? '-10%' : i > daily.length - 6 ? '-90%' : '-50%'})` }}>
          {dayLabel(cur.date)} · {money(cur.revenue)}</div>}
      </div>
    </div>
    <div className="mt-2 flex justify-between pl-[3.25rem] text-xs text-muted sm:pl-14" aria-hidden="true"><span>{dayLabel(daily[0].date)}</span><span>{dayLabel(daily[last].date)}</span></div>
    <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" style={nm}>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-[3px] bg-ink" />Today</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: 'color-mix(in srgb, var(--ink) 30%, transparent)' }} />Earlier days</span>
      {max > 0 && <span>Best day: {dayLabel(peak.date)}, {money(peak.revenue)}</span>}
    </p>
    <table className="sr-only"><caption>Revenue and orders per day</caption><thead><tr><th scope="col">Day</th><th scope="col">Revenue</th><th scope="col">Orders</th></tr></thead>
      <tbody>{daily.map(d => <tr key={d.date}><th scope="row">{dayLabel(d.date)}</th><td>{money(d.revenue)}</td><td>{d.orders}</td></tr>)}</tbody></table>
  </figure>
}

/* ---------- status mix ---------- */
// Pending, Paid and Processing are waiting on the shop, so they lead and are emphasised; Cancelled and Refunded are
// history and stay quiet. Statuses with no orders are left out.
const ACTIONABLE = ['pending', 'paid', 'processing'] as const
const QUIET = ['cancelled', 'refunded'] as const
function StatusMix({ byStatus }: { byStatus: DashboardStats['byStatus'] }) {
  const total = ORDER_STATUSES.reduce((n, s) => n + (byStatus[s] ?? 0), 0)
  if (total === 0) return <Empty title="No orders yet" body="The status mix appears with your first order." />
  const rest = ORDER_STATUSES.filter(s => !(ACTIONABLE as readonly string[]).includes(s) && !(QUIET as readonly string[]).includes(s))
  const order = [...ACTIONABLE, ...rest, ...QUIET].filter(s => (byStatus[s] ?? 0) > 0)
  const waiting = ACTIONABLE.reduce((n, s) => n + (byStatus[s] ?? 0), 0)
  const row = (s: (typeof ORDER_STATUSES)[number]): ReactNode => {
    const n = byStatus[s] ?? 0
    const tone = TONES[statusLabel(s)] ?? '#718096'
    const act = (ACTIONABLE as readonly string[]).includes(s)
    const quiet = (QUIET as readonly string[]).includes(s)
    return <li key={s}><Link href={`/admin/orders?status=${s}`} className={`grid gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-panel ${quiet ? 'opacity-60 hover:opacity-100' : ''}`}>
      <span className="flex items-center justify-between text-sm"><Badge>{statusLabel(s)}</Badge><span className={act ? 'text-base font-semibold' : ''}>{n}</span></span>
      <span aria-hidden="true" className={`${act ? 'h-2' : 'h-1'} overflow-hidden rounded-full bg-line`}><span className="block h-full rounded-full" style={{ width: `${(n / total) * 100}%`, background: quiet ? '#718096' : tone }} /></span></Link></li>
  }
  return <>
    <p className="mb-2 px-2 text-sm text-muted" style={nm}>{waiting > 0 ? `${waiting} order${waiting === 1 ? '' : 's'} waiting on you` : 'Nothing waiting on you'}</p>
    <ul className="grid gap-1">{order.map(row)}</ul>
  </>
}
