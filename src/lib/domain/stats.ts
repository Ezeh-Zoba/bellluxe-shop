// Admin dashboard numbers. Revenue and order counts include only completed sales
// (paid / processing / shipped / delivered); cancelled, refunded and still-pending orders are excluded
// from them but appear in byStatus. A sale is dated by when it was PAID, in the store time zone
// (STORE_TIMEZONE, default Africa/Lagos):
//   today = today, week = the last 7 days including today, month = the last 30 days including today.
import { getDb } from '@/lib/services'
import type { OrderStatus } from '@/lib/types'
import { storeTimeZone } from '@/lib/emails/format'
import { ALL_STATUSES, LOW_STOCK_THRESHOLD, PAID_STATUSES, paidAt, round2 } from './util'

export type Period = { today: number; week: number; month: number; all: number }
export type DashboardStats = {
  revenue: Period
  orders: Period
  aov: number
  byStatus: Record<OrderStatus, number>
  topProducts: { slug: string; name: string; units: number; revenue: number }[]
  lowStock: { slug: string; name: string; stock: number }[]
  subscribers: number
  newCustomers: number
  /** Last 30 days, oldest first, one entry per day (zeros included). */
  daily: { date: string; revenue: number; orders: number }[]
  /** Revenue of the 30 days before the current 30-day window, for "vs previous 30 days". */
  prevMonthRevenue?: number
}

const TOP_PRODUCTS = 5

function dayFormatter(tz: string): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' })
  }
}

/** YYYY-MM-DD of an instant in the formatter's time zone. */
function dayKey(fmt: Intl.DateTimeFormat, when: Date | string | number): string {
  const d = new Date(when)
  if (Number.isNaN(d.getTime())) return ''
  const p = Object.fromEntries(fmt.formatToParts(d).map(part => [part.type, part.value]))
  return `${p.year}-${p.month}-${p.day}`
}

/** Calendar arithmetic on a YYYY-MM-DD key (no time zones involved). */
function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const db = await getDb()
  const [orders, products, subscribers, users] = await Promise.all([db.listOrders(), db.listProducts(), db.listSubscribers(), db.listUsers()])

  const fmt = dayFormatter(storeTimeZone())
  const today = dayKey(fmt, new Date())
  const weekStart = addDays(today, -6)
  const monthStart = addDays(today, -29)
  const prevMonthStart = addDays(today, -59)
  let prevMonthRevenue = 0

  const revenue: Period = { today: 0, week: 0, month: 0, all: 0 }
  const counts: Period = { today: 0, week: 0, month: 0, all: 0 }
  const byStatus = Object.fromEntries(ALL_STATUSES.map(s => [s, 0])) as Record<OrderStatus, number>
  const daily = new Map<string, { revenue: number; orders: number }>()
  for (let i = 29; i >= 0; i--) daily.set(addDays(today, -i), { revenue: 0, orders: 0 })
  const top = new Map<string, { slug: string; name: string; units: number; revenue: number }>()

  for (const order of orders) {
    byStatus[order.status] = (byStatus[order.status] ?? 0) + 1
    if (!PAID_STATUSES.includes(order.status)) continue

    const day = dayKey(fmt, paidAt(order))
    revenue.all += order.total
    counts.all += 1
    if (day >= weekStart && day <= today) {
      revenue.week += order.total
      counts.week += 1
    }
    if (day >= monthStart && day <= today) {
      revenue.month += order.total
      counts.month += 1
    }
    if (day >= prevMonthStart && day < monthStart) prevMonthRevenue += order.total
    if (day === today) {
      revenue.today += order.total
      counts.today += 1
    }
    const bucket = daily.get(day)
    if (bucket) {
      bucket.revenue += order.total
      bucket.orders += 1
    }
    for (const line of order.lines) {
      const row = top.get(line.slug) ?? { slug: line.slug, name: line.name, units: 0, revenue: 0 }
      row.units += line.qty
      row.revenue += line.unitPrice * line.qty
      top.set(line.slug, row)
    }
  }

  const round = (p: Period): Period => ({ today: round2(p.today), week: round2(p.week), month: round2(p.month), all: round2(p.all) })

  return {
    revenue: round(revenue),
    orders: counts,
    aov: counts.all > 0 ? round2(revenue.all / counts.all) : 0,
    byStatus,
    topProducts: [...top.values()]
      .map(r => ({ ...r, revenue: round2(r.revenue) }))
      .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
      .slice(0, TOP_PRODUCTS),
    lowStock: products
      .filter(p => p.availability === 'available' && typeof p.stock === 'number' && p.stock <= LOW_STOCK_THRESHOLD)
      .map(p => ({ slug: p.slug, name: p.name, stock: p.stock as number }))
      .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name)),
    subscribers: subscribers.filter(s => !s.unsubscribed).length,
    newCustomers: users.filter(u => u.role === 'customer' && dayKey(fmt, u.createdAt) >= monthStart).length,
    daily: [...daily.entries()].map(([date, v]) => ({ date, revenue: round2(v.revenue), orders: v.orders })),
    prevMonthRevenue: round2(prevMonthRevenue),
  }
}
