// LIVE Db adapter: Cloud Firestore through firebase-admin. SKELETON: written and
// type-checked, but NOT connected and never run against a real project.
//
// Every method funnels through firestore() in ./firebase-admin, which throws
// `Firebase not connected: ...` until firebase-admin is installed and that one function
// is implemented. The checklist for that lives at the top of ./firebase-admin.ts.
// When you connect it, test adjustStock and nextOrderId first: they are the
// transactional ones, and the rest is plain reads and writes.
//
// ----------------------------------------------------------------------------
// Data model (one collection per Db entity; document id in brackets)
// ----------------------------------------------------------------------------
//   products     [slug]                       Product
//   campaigns    [slug]                       Campaign
//   looks        [slug]                       Look            (Lookbook outfits; products referenced by slug)
//   orders       [order id, e.g. BL-10001]    Order
//   users        [Firebase Auth uid]          User   (email stored lowercase)
//   subscribers  [encodeURIComponent(lowercase email)]   Subscriber
//   discounts    [UPPERCASE code]             Discount
//   referrals    [id]                         Referral
//   newsletters  [id]                         Newsletter
//   stockAlerts  [id]                         StockAlert      (back-in-stock requests; email stored lowercase)
//   messages     [id]                         ContactMessage  (contact form inbox)
//   settings     [store]                      StoreSettings (one document: shippingLagos, shippingNigeria, internationalNote, ...;
//                                             a legacy `shippingFlat` is read as shippingNigeria by normalizeSettings())
//   counters     [orders]                     { last: number }   source of BL-<n> order ids
//   rateLimits   [sha256(key + ":" + window start)]   { count, expiresAt: Timestamp }   one doc per caller per window;
//                                             enable a Firestore TTL policy on rateLimits.expiresAt to clear them (docs/security.md)
//
// ----------------------------------------------------------------------------
// Security rules. All writes and all privileged reads go through the server (the Admin
// SDK ignores rules), so the browser needs almost nothing. Publish these in
// Firestore -> Rules. Everything not listed is denied.
// ----------------------------------------------------------------------------
//   rules_version = '2';
//   service cloud.firestore {
//     match /databases/{database}/documents {
//       match /products/{slug}  { allow read: if true; }
//       match /campaigns/{slug} { allow read: if true; }
//       match /looks/{slug}     { allow read: if true; }   (optional: the storefront reads through the server)
//       match /users/{uid}      { allow read: if request.auth != null && request.auth.uid == uid; }
//       match /orders/{id}      { allow read: if request.auth != null && resource.data.userId == request.auth.uid; }
//     }
//   }
//
// ----------------------------------------------------------------------------
// Notes
// ----------------------------------------------------------------------------
// - Indexes: nothing here needs a composite index. List methods fetch with at most equality
//   filters and sort in memory. That is fine for a boutique catalog, but paginate listOrders,
//   listUsers and listSubscribers (limit + startAfter) before they reach tens of thousands.
// - Order: the mock returns products in seed order, Firestore returns them by document id.
//   If the storefront relies on a specific order, sort by `date` or add a `position` field.
// - Undefined: Firestore rejects `undefined` field values, so every write goes through clean().
import type { Db } from '../contracts'
import type { Campaign, ContactMessage, Discount, Look, Newsletter, Order, Product, Referral, StockAlert, StoreSettings, Subscriber, User } from '../../types'
import { firestore, type FsQuery } from './firebase-admin'
import { DISCOUNT_HOLD_MS, redeemRule, releaseRule, reserveRule } from './discount-rules'
import { defaultSettings, normalizeSettings } from './seed'
import { decideHit, windowBounds } from './rate-window'
import { createHash } from 'node:crypto'

const COL = {
  products: 'products', campaigns: 'campaigns', looks: 'looks', orders: 'orders', users: 'users', subscribers: 'subscribers',
  discounts: 'discounts', referrals: 'referrals', newsletters: 'newsletters', stockAlerts: 'stockAlerts', messages: 'messages', settings: 'settings', counters: 'counters',
  rateLimits: 'rateLimits',
} as const

const lower = (s: string) => s.trim().toLowerCase()
const upper = (s: string) => s.trim().toUpperCase()
const clean = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const newestFirst = <T>(list: T[], at: (x: T) => string | undefined) => list.sort((a, b) => (at(b) ?? '').localeCompare(at(a) ?? ''))

const collection = async (name: string) => (await firestore()).collection(name)
const docRef = async (name: string, id: string) => (await collection(name)).doc(id)

async function list<T>(name: string): Promise<T[]> {
  return (await (await collection(name)).get()).docs.map(d => d.data() as T)
}

async function getById<T>(name: string, id: string): Promise<T | null> {
  const snap = await (await docRef(name, id)).get()
  return snap.exists ? (snap.data() as T) : null
}

async function getWhere<T>(name: string, field: string, value: unknown): Promise<T | null> {
  const snap = await (await collection(name)).where(field, '==', value).limit(1).get()
  return snap.docs[0] ? (snap.docs[0].data() as T) : null
}

async function save<T extends object>(name: string, id: string, value: T): Promise<T> {
  await (await docRef(name, id)).set(clean(value))
  return value
}

/** One discount read-decide-write inside a transaction (Firestore retries it if another writer got in first). */
async function discountStep<T>(code: string, decide: (d: Discount | null) => { out: T; next: Discount | null }): Promise<T> {
  const db = await firestore()
  const ref = db.collection(COL.discounts).doc(upper(code))
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref)
    const { out, next } = decide(snap.exists ? (snap.data() as Discount) : null)
    if (next) tx.set(ref, clean(next))
    return out
  })
}

async function remove(name: string, id: string): Promise<void> {
  await (await docRef(name, id)).delete()
}

const firestoreDb: Db = {
  // catalog
  listProducts: () => list<Product>(COL.products),
  getProduct: slug => getById<Product>(COL.products, slug),
  saveProduct: p => save(COL.products, p.slug, p),
  deleteProduct: slug => remove(COL.products, slug),
  listCampaigns: () => list<Campaign>(COL.campaigns),
  saveCampaign: c => save(COL.campaigns, c.slug, c),
  deleteCampaign: slug => remove(COL.campaigns, slug),
  async listLooks() {
    return (await list<Look>(COL.looks)).sort((a, b) => a.position - b.position)
  },
  saveLook: l => save(COL.looks, l.slug, l),
  deleteLook: slug => remove(COL.looks, slug),

  /** Atomic read-modify-write inside a transaction. Firestore retries it if another writer got in first. */
  async adjustStock(slug, delta) {
    const db = await firestore()
    const ref = db.collection(COL.products).doc(slug)
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref)
      if (!snap.exists) throw new Error('PRODUCT_NOT_FOUND')
      const stock = (snap.data() as Product).stock
      if (stock == null) return null // untracked product
      const next = stock + delta
      if (next < 0) throw new Error('INSUFFICIENT_STOCK')
      tx.update(ref, { stock: next })
      return next
    })
  },

  // orders
  async listOrders(filter) {
    let q: FsQuery = await collection(COL.orders)
    if (filter?.userId) q = q.where('userId', '==', filter.userId)
    if (filter?.status) q = q.where('status', '==', filter.status)
    return newestFirst((await q.get()).docs.map(d => d.data() as Order), o => o.createdAt)
  },
  getOrder: id => getById<Order>(COL.orders, id),
  getOrderByReference: ref => getWhere<Order>(COL.orders, 'paymentReference', ref),
  /** Increments counters/orders in a transaction, so two checkouts never get the same number. */
  async nextOrderId() {
    const db = await firestore()
    const ref = db.collection(COL.counters).doc('orders')
    const n = await db.runTransaction(async tx => {
      const snap = await tx.get(ref)
      const next = (snap.exists ? Number((snap.data() as { last?: number }).last) || 10000 : 10000) + 1
      tx.set(ref, { last: next })
      return next
    })
    return `BL-${n}`
  },
  saveOrder: o => save(COL.orders, o.id, o),
  async claimPendingOrder(o) {
    const db = await firestore()
    const ref = db.collection(COL.orders).doc(o.id)
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref)
      if (!snap.exists || (snap.data() as Order).status !== 'pending') return false
      tx.set(ref, clean(o))
      return true
    })
  },

  // users
  async listUsers() {
    return newestFirst(await list<User>(COL.users), u => u.createdAt)
  },
  getUser: id => getById<User>(COL.users, id),
  getUserByEmail: email => getWhere<User>(COL.users, 'email', lower(email)),
  getUserByReferralCode: code => getWhere<User>(COL.users, 'referralCode', upper(code)),
  saveUser: u => save(COL.users, u.id, { ...u, email: lower(u.email) }),

  // marketing
  async listSubscribers() {
    return newestFirst(await list<Subscriber>(COL.subscribers), s => s.subscribedAt)
  },
  getSubscriber: email => getById<Subscriber>(COL.subscribers, encodeURIComponent(lower(email))),
  saveSubscriber: s => save(COL.subscribers, encodeURIComponent(lower(s.email)), { ...s, email: lower(s.email) }),
  listDiscounts: () => list<Discount>(COL.discounts),
  getDiscount: code => getById<Discount>(COL.discounts, upper(code)),
  saveDiscount: d => save(COL.discounts, upper(d.code), { ...d, code: upper(d.code) }),
  reserveDiscount: (code, orderId) => discountStep(code, d => { const r = reserveRule(d, orderId, Date.now(), DISCOUNT_HOLD_MS); return { out: r.ok, next: r.next } }),
  releaseDiscount: async (code, orderId) => { await discountStep(code, d => ({ out: undefined, next: releaseRule(d, orderId) })) },
  redeemDiscount: (code, orderId) => discountStep(code, d => { const r = redeemRule(d, orderId); return { out: r.result, next: r.next } }),
  async listReferrals() {
    return newestFirst(await list<Referral>(COL.referrals), r => r.createdAt)
  },
  saveReferral: r => save(COL.referrals, r.id, r),
  async listNewsletters() {
    return newestFirst(await list<Newsletter>(COL.newsletters), n => n.createdAt)
  },
  saveNewsletter: n => save(COL.newsletters, n.id, n),
  deleteNewsletter: id => remove(COL.newsletters, id),

  // back-in-stock alerts + contact inbox. No rules entry needed: only the server (Admin SDK) touches
  // them, and anything not listed in the rules above is denied to browsers.
  async listStockAlerts() {
    return newestFirst(await list<StockAlert>(COL.stockAlerts), a => a.createdAt)
  },
  saveStockAlert: a => save(COL.stockAlerts, a.id, { ...a, email: lower(a.email) }),
  async listMessages() {
    return newestFirst(await list<ContactMessage>(COL.messages), m => m.createdAt)
  },
  saveMessage: m => save(COL.messages, m.id, m),

  // settings (one document; defaults until the admin saves it the first time)
  async getSettings() {
    return normalizeSettings((await getById<StoreSettings>(COL.settings, 'store')) ?? defaultSettings())
  },
  saveSettings: s => save(COL.settings, 'store', s),

  /**
   * One transaction (one read, at most one write) on a document per (hashed key, window). The id is a hash so IP
   * addresses are not stored in plain text. A caller already over the limit costs a read only, no write.
   * `expiresAt` is a Date, which the Admin SDK stores as a Timestamp, so a TTL policy on it can clean up.
   */
  async hitRateLimit(key, limit, windowMs) {
    const db = await firestore()
    const now = Date.now()
    const { start } = windowBounds(now, windowMs)
    const id = createHash('sha256').update(`${key}:${start}`).digest('hex')
    const ref = db.collection(COL.rateLimits).doc(id)
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref)
      const prev = snap.exists ? Number((snap.data() as { count?: number }).count) || 0 : 0
      const hit = decideHit(prev, limit, now, windowMs)
      if (hit.nextCount !== null) tx.set(ref, { count: hit.nextCount, expiresAt: new Date(hit.windowEnd + 60_000) })
      return { ok: hit.ok, remaining: hit.remaining, retryAfterSec: hit.retryAfterSec }
    })
  },
}

export default firestoreDb
