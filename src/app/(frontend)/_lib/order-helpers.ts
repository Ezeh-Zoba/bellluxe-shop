// Pure order helpers (delivery estimate, buy again). No server-only imports, so client components can use them too.
import { isSoldOut, maxQty } from '@/components/stock'
import type { Order, OrderLine, Product } from '@/lib/types'

/* ---------- delivery estimate ---------- */

// Same windows the Shipping & returns page publishes: Lagos 2 to 4 business days, other Nigerian states 5 to 10.
// International orders are quoted by email, so they get no estimate.
const WINDOWS = { lagos: [2, 4], nigeria: [5, 10] } as const

const shortDay = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short' })
const shortParts = (d: Date) => ({ day: new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric' }).format(d), month: new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', month: 'short' }).format(d) })

/** "16 Dec" in Lagos time, or '' for a missing or invalid timestamp. */
export function formatShort(iso: string | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : shortDay.format(d)
}

function addBusinessDays(from: Date, n: number): Date {
  const d = new Date(from)
  let left = n
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1)
    const weekday = d.getUTCDay()
    if (weekday !== 0 && weekday !== 6) left--
  }
  return d
}

/** When did the order reach this status (latest history entry)? */
export const statusAt = (order: Pick<Order, 'history'>, status: Order['status']): string | undefined =>
  [...(order.history ?? [])].reverse().find(h => h.status === status)?.at

/** Expected arrival window for a shipped Nigerian order, e.g. { range: "18 to 22 Dec" }. Null when unknown. */
export function deliveryEstimate(order: Pick<Order, 'status' | 'address' | 'history' | 'updatedAt'>): { range: string } | null {
  if (order.status !== 'shipped') return null
  if (!/nigeria/i.test(order.address.country)) return null
  const shipped = new Date(statusAt(order, 'shipped') ?? order.updatedAt)
  if (Number.isNaN(shipped.getTime())) return null
  const [min, max] = /lagos/i.test(order.address.state) ? WINDOWS.lagos : WINDOWS.nigeria
  const a = shortParts(addBusinessDays(shipped, min))
  const b = shortParts(addBusinessDays(shipped, max))
  return { range: a.month === b.month ? `${a.day} to ${b.day} ${b.month}` : `${a.day} ${a.month} to ${b.day} ${b.month}` }
}

/* ---------- buy again ---------- */

export type ReorderItem = { slug: string; variant: number; size: string; qty: number; max: number }
export type ReorderPlan = { items: ReorderItem[]; skipped: number }

/** Which lines of a past order can go straight back into the bag? Sold-out, retired or size-less pieces are skipped. */
export function planReorder(lines: OrderLine[], products: Product[]): ReorderPlan {
  const items: ReorderItem[] = []
  let skipped = 0
  for (const l of lines) {
    const p = products.find(x => x.slug === l.slug)
    if (!p || isSoldOut(p) || p.variants.length === 0) { skipped++; continue }
    const found = p.variants.findIndex(v => (v.color ?? '') === (l.color ?? ''))
    const variant = found >= 0 ? found : 0
    const size = l.size ?? ''
    if (size && !p.variants[variant].sizes.includes(size)) { skipped++; continue }
    const max = maxQty(p)
    if (max < 1) { skipped++; continue }
    const existing = items.find(i => i.slug === l.slug && i.variant === variant && i.size === size)
    if (existing) existing.qty = Math.min(max, existing.qty + l.qty)
    else items.push({ slug: l.slug, variant, size, qty: Math.min(max, l.qty), max })
  }
  return { items, skipped }
}
