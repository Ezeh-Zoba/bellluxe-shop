// Client-safe helpers and shapes shared by the admin pages, client components and server actions.
// Nothing in here may import server-only modules (services, domain, next/headers).
import type { Address, Order, OrderStatus, Product } from '@/lib/types'

/* ---------- action results ---------- */
/** What every admin server action returns. Serialisable, so the UI can show errors next to the fields. */
export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error?: string; fieldErrors?: Record<string, string> }

/* ---------- constants ---------- */
export const LOW_STOCK_THRESHOLD = 3
export const STORE_TZ = 'Africa/Lagos'
export const ORDER_STATUSES: OrderStatus[] = ['pending', 'paid', 'processing', 'ready', 'shipped', 'delivered', 'cancelled', 'refunded']
export const STANDARD_SIZES = ['S', 'M', 'L', 'XL', 'XXL']
export const DEFAULT_CATEGORIES = ['Shirts', 'Tees', 'Casual', 'Accessories']

/* ---------- formatting (deterministic on the server and in the browser, so hydration never mismatches) ---------- */
export const money = (n: number) => `₦${Math.round(n || 0).toLocaleString('en-US')}`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
let formatter: Intl.DateTimeFormat | undefined
function parts(iso: string | undefined) {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  formatter ??= new Intl.DateTimeFormat('en-US', { timeZone: STORE_TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
  const o: Record<string, string> = {}
  for (const p of formatter.formatToParts(d)) o[p.type] = p.value
  return { y: o.year, m: Number(o.month), d: o.day, hh: (o.hour === '24' ? '00' : o.hour).padStart(2, '0'), mm: o.minute.padStart(2, '0') }
}
export const fmtDate = (iso?: string) => { const p = parts(iso); return p ? `${p.d} ${MONTHS[p.m - 1]} ${p.y}` : '—' }
export const fmtDateTime = (iso?: string) => { const p = parts(iso); return p ? `${p.d} ${MONTHS[p.m - 1]} ${p.y}, ${p.hh}:${p.mm}` : '—' }
export const hourInStore = (iso: string) => Number(parts(iso)?.hh ?? 12)
/** 'YYYY-MM-DD' (as used by the stats) to '12 Dec'. */
export const dayLabel = (ymd: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : ymd }

/**
 * An order that never became a sale: still waiting for payment, or cancelled without ever having been paid
 * (for example the payment failed or the checkout was abandoned). These are hidden from the main Orders list.
 */
export const isAbandoned = (o: Pick<Order, 'status' | 'history'>) =>
  o.status === 'pending' || (o.status === 'cancelled' && !o.history.some(h => h.status === 'paid'))

/** `fulfilment` only changes 'delivered' (a pickup order is "Collected") and 'ready' ("Ready for pickup"). */
export const statusLabel = (s: string, fulfilment?: string) => s === 'ready' ? 'Ready for pickup' : s === 'delivered' && fulfilment === 'pickup' ? 'Collected' : s.charAt(0).toUpperCase() + s.slice(1)
export const newestFirst = <T extends { createdAt: string }>(list: T[]) => [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

/* ---------- image uploads ---------- */
export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024
export const UPLOAD_ACCEPT = 'image/png,image/jpeg,image/webp,image/avif,image/gif'
export const UPLOAD_TYPES = UPLOAD_ACCEPT.split(',')

/* ---------- slugs ---------- */
export function slugify(input: string): string {
  return input.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '')
}
/** A slug from `base` that is not in `taken`: appends -2, -3, ... when needed. */
export function uniqueSlug(base: string, taken: Iterable<string>): string {
  const set = new Set(taken)
  const root = slugify(base) || 'item'
  if (!set.has(root)) return root
  for (let i = 2; i < 1000; i++) { const s = `${root.slice(0, 74)}-${i}`; if (!set.has(s)) return s }
  return `${root.slice(0, 60)}-${Date.now().toString(36)}`
}

/* ---------- stock ---------- */
export type StockState = 'untracked' | 'sold-out' | 'low' | 'ok'
export const stockState = (stock: number | null | undefined): StockState => (stock == null ? 'untracked' : stock <= 0 ? 'sold-out' : stock <= LOW_STOCK_THRESHOLD ? 'low' : 'ok')
export function productStatus(p: Pick<Product, 'availability' | 'stock'>): 'Archive' | 'Sold out' | 'Low stock' | 'In stock' {
  if (p.availability === 'archive') return 'Archive'
  const s = stockState(p.stock)
  return s === 'sold-out' ? 'Sold out' : s === 'low' ? 'Low stock' : 'In stock'
}

/* ---------- CSV (client side) ---------- */
export function toCsv(rows: unknown[][]): string {
  const cell = (v: unknown) => {
    let s = v == null ? '' : String(v)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // stop spreadsheets from running a cell as a formula
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return rows.map(r => r.map(cell).join(',')).join('\r\n')
}
export function downloadCsv(filename: string, rows: unknown[][]) {
  const blob = new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/* ---------- shapes passed from server pages to client components ---------- */
export type DashboardStats = {
  revenue: { today: number; week: number; month: number; all: number }
  orders: { today: number; week: number; month: number; all: number }
  aov: number
  byStatus: Record<OrderStatus, number>
  topProducts: { slug: string; name: string; units: number; revenue: number }[]
  lowStock: { slug: string; name: string; stock: number }[]
  subscribers: number
  newCustomers: number
  daily: { date: string; revenue: number; orders: number }[]
}

export type RecentOrder = { id: string; name: string; email: string; total: number; status: OrderStatus; createdAt: string; summary: string }

/** The few product fields the collection cards and the newsletter editor need. */
export type ProductLite = { slug: string; name: string; reference?: string; price: number; availability: Product['availability']; collection?: string; photo?: { url: string; alt: string } }

export type CustomerRow = {
  id: string; name: string; email: string; provider: 'password' | 'google'; emailVerified: boolean; createdAt: string
  orderCount: number; lifetimeSpend: number; lastOrderAt?: string
  referralCode: string; referredByName?: string; referred: number; rewarded: number; earned: number
  rewardCredit: number; firstOrderDiscountAvailable: boolean
  addresses: Address[]
  orders: Pick<Order, 'id' | 'status' | 'total' | 'createdAt'>[]
}

export type MessageRow = { id: string; name: string; email: string; subject?: string; message: string; read: boolean; createdAt: string }

/** One un-notified back-in-stock request. */
export type StockAlertRow = { id: string; email: string; slug: string; color?: string; size?: string; createdAt: string }

export type SubscriberRow = { email: string; source: string; discountCode?: string; codeRedeemed?: boolean; subscribedAt: string; unsubscribed: boolean }

export type DiscountRow = {
  code: string; type: 'percent' | 'fixed'; value: number; email?: string; singleUse: boolean; firstOrderOnly: boolean
  redeemed: boolean; redeemedByOrder?: string; expiresAt?: string; source: 'newsletter' | 'referral' | 'manual'
}

export type NlBlock =
  | { id: number; type: 'heading'; text: string }
  | { id: number; type: 'text'; text: string }
  | { id: number; type: 'image'; src: string; alt: string; caption: string }
  | { id: number; type: 'product'; slug: string }
  | { id: number; type: 'button'; label: string; url: string }
  | { id: number; type: 'divider' }

export type NewsletterRow = {
  id: string; subject: string; preview: string; status: 'draft' | 'sent'
  sentAt?: string; recipientCount?: number; createdAt: string
  blocks: NlBlock[]
  /** The sent HTML, only included for sent newsletters (so they can be previewed read-only). */
  html?: string
}

/* ---------- form payloads (what the client sends; the server re-validates every field) ---------- */
export type PhotoInput = { url: string; alt: string }
export type ProductInput = {
  slug: string; name: string; reference: string; price: string; previousPrice: string
  availability: 'available' | 'archive'; categories: string[]; collection: string
  description: string; fit: string; fabric: string; featured: boolean; fresh: boolean
  photos: PhotoInput[]
  variants: { color: string; sizes: string[]; photos: PhotoInput[]; source?: string }[]
  /** Prices in the other markets, as typed. A market with no price is not sold there. Left out = keep what is saved. */
  markets?: Record<string, { price: string; previousPrice: string; available: boolean }>
  /** Only used when creating. Empty = do not track stock. */
  stock: string
}
export type CollectionInput = { slug: string; title: string; eyebrow: string; description: string; imageUrl: string; imageAlt: string; hero: boolean }
export type SettingsInput = { shippingLagos: string; shippingNigeria: string; internationalNote: string; freeShippingThreshold: string; newsletterDiscountPercent: string; referralReward: string; supportEmail: string; instagramUrl: string; homeVideoUrl: string; pickupEnabled: string; pickupAddress: string; /** Weekdays as comma-separated numbers, 0 = Sunday ("1,2,3"). */ pickupDays: string; /** 24-hour HH:MM, or empty. */ pickupOpens: string; pickupCloses: string; ordersPaused: string }
export type LookInput = { slug: string; title: string; note: string; imageUrl: string; imageAlt: string; products: string[]; published: boolean }
export type DiscountInput = { code: string; type: 'percent' | 'fixed'; value: string; email: string; singleUse: boolean; firstOrderOnly: boolean; expiresOn: string }
export type NewsletterInput = { id: string | null; subject: string; preview: string; blocks: NlBlock[] }
export type OrderStatusInput = { trackingNumber?: string; carrier?: string; note?: string }
