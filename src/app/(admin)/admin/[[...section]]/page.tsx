import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { getDb, modes } from '@/lib/services'
import { normalizeMarkets } from '@/lib/pricing/markets'
import { getDashboardStats, maybeSweep } from '@/lib/domain'
import type { Order, Product, Referral, User } from '@/lib/types'
import { getAdminAccess } from '../../_lib/guard'
import { decodeBlocks, fallbackBlocks } from '../../_lib/newsletter-html'
import { isAbandoned, newestFirst, ORDER_STATUSES, type CustomerRow, type DiscountRow, type MessageRow, type NewsletterRow, type ProductLite, type RecentOrder, type StockAlertRow, type SubscriberRow } from '../../_lib/shared'
import Collections from './collections'
import Looks from './looks'
import Markets from './markets'
import Customers from './customers'
import Inventory from './inventory'
import Messages from './messages'
import Newsletter from './newsletter'
import Orders from './orders'
import Overview from './overview'
import Products from './products'
import { sections } from './sections'
import Settings from './settings'

type SearchParams = Record<string, string | string[] | undefined>
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.slice(0, 120)

/** Cancels checkouts that were never paid. Cheap and idempotent; a failure here must never break the page. */
async function sweep() {
  try { await maybeSweep() } catch { /* the sweep is housekeeping only */ }
}

const lite = (p: Product): ProductLite => ({ slug: p.slug, name: p.name, reference: p.reference, price: p.price, availability: p.availability, collection: p.collection, photo: p.photos[0] })

function recentOrder(o: Order): RecentOrder {
  return { id: o.id, name: o.name, email: o.email, total: o.total, status: o.status, createdAt: o.createdAt, summary: o.lines.map(l => `${l.name} × ${l.qty}`).join(', ') }
}

/** One row per customer: orders and spend (from their orders, matched by account or by email), referrals and credit. */
function customerRows(users: User[], orders: Order[], referrals: Referral[]): CustomerRow[] {
  const byCode = new Map(users.map(u => [u.referralCode, u]))
  return users.filter(u => u.role === 'customer').map(u => {
    const mine = orders.filter(o => o.userId === u.id || (o.userId === null && o.email.toLowerCase() === u.email.toLowerCase()))
    const paid = mine.filter(o => ['paid', 'processing', 'ready', 'shipped', 'delivered'].includes(o.status))
    const made = referrals.filter(r => r.referrerId === u.id)
    const sorted = newestFirst(mine)
    return {
      id: u.id, name: u.name, email: u.email, provider: u.provider, emailVerified: u.emailVerified, createdAt: u.createdAt,
      orderCount: mine.length, lifetimeSpend: paid.reduce((n, o) => n + o.total, 0), lastOrderAt: sorted[0]?.createdAt,
      referralCode: u.referralCode, referredByName: u.referredBy ? byCode.get(u.referredBy)?.name : undefined,
      referred: made.length, rewarded: made.filter(r => r.rewarded).length, earned: made.filter(r => r.rewarded).reduce((n, r) => n + r.rewardAmount, 0),
      rewardCredit: u.rewardCredit, firstOrderDiscountAvailable: u.firstOrderDiscountAvailable, addresses: u.addresses,
      orders: sorted.slice(0, 20).map(o => ({ id: o.id, status: o.status, total: o.total, createdAt: o.createdAt })),
    }
  }).sort((a, b) => b.lifetimeSpend - a.lifetimeSpend || b.createdAt.localeCompare(a.createdAt))
}

/** "Orders | Belluxe Admin" instead of the layout's generic title, so tabs and history are distinguishable. */
export async function generateMetadata({ params }: { params: Promise<{ section?: string[] }> }): Promise<Metadata> {
  const [slug = ''] = (await params).section ?? []
  const name = sections.find(s => s.slug === slug)?.name
  return name ? { title: `${name} | Belluxe Admin` } : {}
}

export default async function AdminPage({ params, searchParams }: { params: Promise<{ section?: string[] }>; searchParams: Promise<SearchParams> }) {
  await connection()
  // The layout also checks, but layouts do not re-render on client navigation: every page load checks again.
  const access = await getAdminAccess()
  if (access.kind !== 'ok') return null

  const [slug = '', extra] = (await params).section ?? []
  if (extra || !sections.some(s => s.slug === slug)) notFound() // layout.tsx already 404s these before streaming; kept as a second guard
  const sp = await searchParams
  const key = `${slug}?${JSON.stringify(sp)}` // a new deep link (for example ?open=BL-10001) remounts the section with fresh state
  const db = await getDb()

  switch (slug) {
    case '': {
      await sweep()
      const [stats, orders, newsletters, messages, products] = await Promise.all([getDashboardStats(), db.listOrders(), db.listNewsletters(), db.listMessages(), db.listProducts()])
      // The edition label ("Edition 02") tells apart products that share a name.
      const editions = Object.fromEntries(products.filter(p => p.reference).map(p => [p.slug, p.reference as string]))
      return <Overview key={key} stats={stats} recent={newestFirst(orders.filter(o => !isAbandoned(o))).slice(0, 6).map(recentOrder)} drafts={newsletters.filter(n => n.status === 'draft').length}
        unread={messages.filter(m => !m.read).length} unpaid={orders.filter(o => o.status === 'pending').length} editions={editions} nowIso={new Date().toISOString()} />
    }
    case 'products': {
      const [products, campaigns, settings] = await Promise.all([db.listProducts(), db.listCampaigns(), db.getSettings()])
      const sorted = [...products].sort((a, b) => Number(b.availability === 'available') - Number(a.availability === 'available') || b.date.localeCompare(a.date) || a.name.localeCompare(b.name))
      return <Products key={key} products={sorted} collections={campaigns.map(c => ({ slug: c.slug, title: c.title }))} markets={normalizeMarkets(settings.markets)} initialEdit={first(sp.edit)} initialQuery={first(sp.q)} />
    }
    case 'orders': {
      await sweep()
      const status = first(sp.status)
      return <Orders key={key} orders={newestFirst(await db.listOrders())} initialQuery={first(sp.q)} initialStatus={ORDER_STATUSES.find(s => s === status)} initialOpen={first(sp.open)} />
    }
    case 'inventory': {
      const [products, alerts] = await Promise.all([db.listProducts(), db.listStockAlerts()])
      const waiting: StockAlertRow[] = alerts.filter(a => !a.notified).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(a => ({ id: a.id, email: a.email, slug: a.slug, color: a.color, size: a.size, createdAt: a.createdAt }))
      return <Inventory key={key} products={products} alerts={waiting} initialQuery={first(sp.q)} />
    }
    case 'messages': {
      const messages: MessageRow[] = (await db.listMessages()).map(m => ({ id: m.id, name: m.name, email: m.email, subject: m.subject, message: m.message, read: m.read, createdAt: m.createdAt }))
      return <Messages key={key} messages={messages} initialQuery={first(sp.q)} />
    }
    case 'customers': {
      const [users, orders, referrals] = await Promise.all([db.listUsers(), db.listOrders(), db.listReferrals()])
      return <Customers key={key} customers={customerRows(users, orders, referrals)} initialQuery={first(sp.q)} />
    }
    case 'collections': {
      const [campaigns, products] = await Promise.all([db.listCampaigns(), db.listProducts()])
      return <Collections key={key} campaigns={campaigns} products={products.map(lite)} />
    }
    case 'markets': {
      const [products, settings] = await Promise.all([db.listProducts(), db.getSettings()])
      return <Markets key={key} markets={normalizeMarkets(settings.markets)} products={products} />
    }
    case 'looks': {
      const [looks, products] = await Promise.all([db.listLooks(), db.listProducts()])
      return <Looks key={key} looks={looks} products={products.map(lite)} />
    }
    case 'newsletter': {
      const [subs, discounts, newsletters, products] = await Promise.all([db.listSubscribers(), db.listDiscounts(), db.listNewsletters(), db.listProducts()])
      const redeemed = new Set(discounts.filter(d => d.redeemed).map(d => d.code))
      const subscribers: SubscriberRow[] = [...subs].sort((a, b) => b.subscribedAt.localeCompare(a.subscribedAt))
        .map(s => ({ email: s.email, source: s.source, discountCode: s.discountCode, codeRedeemed: s.discountCode ? redeemed.has(s.discountCode) : undefined, subscribedAt: s.subscribedAt, unsubscribed: s.unsubscribed }))
      const history: NewsletterRow[] = newestFirst(newsletters).map(n => ({
        id: n.id, subject: n.subject, preview: n.preview ?? '', status: n.status, sentAt: n.sentAt, recipientCount: n.recipientCount, createdAt: n.createdAt,
        blocks: decodeBlocks(n.body) ?? fallbackBlocks(n.body), html: n.status === 'sent' ? n.body : undefined,
      }))
      const codes: DiscountRow[] = discounts.map(d => ({ code: d.code, type: d.type, value: d.value, email: d.email, singleUse: d.singleUse, firstOrderOnly: d.firstOrderOnly, redeemed: d.redeemed, redeemedByOrder: d.redeemedByOrder, expiresAt: d.expiresAt, source: d.source }))
      return <Newsletter key={key} subscribers={subscribers} newsletters={history} discounts={codes} products={products.map(lite)} adminEmail={access.session.email} nowIso={new Date().toISOString()} />
    }
    case 'settings': {
      return <Settings key={key} settings={await db.getSettings()} services={modes} />
    }
    default:
      notFound()
  }
}
