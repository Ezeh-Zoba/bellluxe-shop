// MOCK Db adapter: an in-memory store seeded from db/seed.ts.
//
// - State lives on globalThis, so it survives hot reloads and is shared by every
//   route/layer in the same server process.
// - In dev it is also persisted to .data/mock-db.json (debounced, best effort), so
//   orders, stock and signups survive a server restart. Delete that file to reset.
//   Persistence is skipped on Vercel and in production builds: there the store simply
//   lives in memory (and is NOT shared between serverless instances, so a mock
//   deployment is for demos only).
// - Every mutation is serialised through one promise queue, which is what makes
//   adjustStock atomic: two concurrent checkouts can never both take the last unit.
// - Reads and writes hand out copies, like a real database would, so callers cannot
//   change stored records by accident.
import fs from 'node:fs'
import path from 'node:path'
import type { Db } from '../contracts'
import type { Discount, StoreSettings } from '../../types'
import { DISCOUNT_HOLD_MS, redeemRule, releaseRule, reserveRule } from './discount-rules'
import { dataPath, persistEnabled } from './persist'
import { hitMemoryWindow } from './rate-window'
import { SEED_VERSION, buildSeed, normalizeSettings, seedLooks, seedMessages, seedPriceScale, seedStockAlerts, type MockState } from './seed'

type Store = {
  /** Seed version + price scale. A persisted file with a different key is ignored. */
  key: string
  state: MockState
  queue: Promise<void>
  timer: ReturnType<typeof setTimeout> | null
  warned: boolean
}

const g = globalThis as typeof globalThis & { __belluxeMockDb?: Store; __belluxeMockRate?: Map<string, { start: number; count: number }> }

// ---------------------------------------------------------------------------
// Persistence (dev only, best effort)
// ---------------------------------------------------------------------------
const dataFile = () => dataPath('mock-db.json')
const seedKey = () => `${SEED_VERSION}@${seedPriceScale()}`

const LISTS = ['products', 'campaigns', 'orders', 'users', 'subscribers', 'discounts', 'referrals', 'newsletters']

function isState(v: unknown): v is MockState {
  if (!v || typeof v !== 'object') return false
  const s = v as Record<string, unknown>
  return LISTS.every(k => Array.isArray(s[k])) && !!s.settings && !!s.counters
}

/**
 * Collections added after SEED_VERSION 2 (back-in-stock alerts, contact inbox). A file written by
 * an older build lacks them. Rather than discarding the whole file (and the dev's orders), they are
 * added here, starting from the sample rows so the admin views have something to show.
 */
function migrate(state: MockState): MockState {
  const now = Date.now()
  if (!Array.isArray(state.stockAlerts)) state.stockAlerts = seedStockAlerts(now)
  if (!Array.isArray(state.messages)) state.messages = seedMessages(now)
  if (!Array.isArray(state.looks)) state.looks = seedLooks()
  // Settings added with store pickup.
  if (typeof (state.settings as Partial<StoreSettings>).pickupEnabled !== 'boolean') state.settings = normalizeSettings(state.settings)
  // Shipping zones: an older file has one `shippingFlat` (-> shippingNigeria; Lagos gets its default).
  const st = state.settings as Partial<StoreSettings> & { shippingFlat?: number }
  if ('shippingFlat' in st || typeof st.shippingLagos !== 'number' || typeof st.shippingNigeria !== 'number' || typeof st.internationalNote !== 'string') {
    state.settings = normalizeSettings(st)
  }
  return state
}

function loadFromDisk(key: string): MockState | null {
  if (!persistEnabled()) return null
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile(), 'utf8')) as { key?: string; state?: unknown }
    return parsed.key === key && isState(parsed.state) ? migrate(parsed.state) : null
  } catch {
    return null // no file yet, unreadable, or stale: start from the seed
  }
}

async function writeToDisk(s: Store) {
  const file = dataFile()
  const body = JSON.stringify({ key: s.key, savedAt: new Date().toISOString(), state: s.state }, null, 2)
  try {
    await fs.promises.mkdir(path.dirname(file), { recursive: true })
    try {
      await fs.promises.writeFile(`${file}.tmp`, body)
      await fs.promises.rename(`${file}.tmp`, file)
    } catch {
      await fs.promises.writeFile(file, body) // e.g. rename blocked by a file lock on Windows
    }
  } catch (err) {
    if (!s.warned) {
      s.warned = true
      console.warn('[mock-db] could not write .data/mock-db.json, staying in memory only:', err instanceof Error ? err.message : err)
    }
  }
}

function schedulePersist(s: Store) {
  if (!persistEnabled() || s.timer) return
  s.timer = setTimeout(() => {
    s.timer = null
    void writeToDisk(s)
  }, 120)
  ;(s.timer as unknown as { unref?: () => void }).unref?.()
}

// ---------------------------------------------------------------------------
// Store lifecycle
// ---------------------------------------------------------------------------
function createStore(fresh = false): Store {
  const key = seedKey()
  const state = (!fresh && loadFromDisk(key)) || buildSeed()
  return { key, state, queue: Promise.resolve(), timer: null, warned: false }
}

function store(): Store {
  const existing = g.__belluxeMockDb
  if (existing && existing.key === seedKey()) {
    migrate(existing.state) // a store created by a server that started before round 2 (HMR keeps globalThis)
    return existing
  }
  return (g.__belluxeMockDb = createStore())
}

/** Dev/test helper: throw everything away and re-seed (also overwrites the persisted file). */
export function resetMockDb(): void {
  const s = (g.__belluxeMockDb = createStore(true))
  schedulePersist(s)
}

const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v))

/** Read: runs against current state, returns a copy. */
const read = <T>(fn: (s: MockState) => T): Promise<T> => {
  try {
    return Promise.resolve(clone(fn(store().state)))
  } catch (err) {
    return Promise.reject(err)
  }
}

/** Write: serialised behind every earlier write, returns a copy, then schedules a persist. */
const write = <T>(fn: (s: MockState) => T): Promise<T> => {
  const s = store()
  const run = s.queue.then(() => {
    const out = fn(s.state)
    schedulePersist(s)
    return clone(out)
  })
  s.queue = run.then(() => undefined, () => undefined) // a failed write must not wedge the queue
  return run
}

function upsert<T>(list: T[], item: T, same: (x: T) => boolean) {
  const i = list.findIndex(same)
  if (i >= 0) list[i] = item
  else list.push(item)
}

const lower = (s: string) => s.trim().toLowerCase()
const newestFirst = <T>(list: T[], at: (x: T) => string | undefined) =>
  [...list].sort((a, b) => (at(b) ?? '').localeCompare(at(a) ?? ''))

// ---------------------------------------------------------------------------
// The adapter
// ---------------------------------------------------------------------------
const mockDb: Db = {
  // catalog (insertion order = seed order, which the storefront relies on)
  listProducts: () => read(s => s.products),
  getProduct: slug => read(s => s.products.find(p => p.slug === slug) ?? null),
  saveProduct: p => write(s => (upsert(s.products, clone(p), x => x.slug === p.slug), p)),
  deleteProduct: slug => write(s => { s.products = s.products.filter(p => p.slug !== slug) }),
  listCampaigns: () => read(s => s.campaigns),
  saveCampaign: c => write(s => (upsert(s.campaigns, clone(c), x => x.slug === c.slug), c)),
  deleteCampaign: slug => write(s => { s.campaigns = s.campaigns.filter(c => c.slug !== slug) }),
  listLooks: () => read(s => [...s.looks].sort((a, b) => a.position - b.position)),
  saveLook: l => write(s => (upsert(s.looks, clone(l), x => x.slug === l.slug), l)),
  deleteLook: slug => write(s => { s.looks = s.looks.filter(l => l.slug !== slug) }),

  adjustStock: (slug, delta) => write(s => {
    const p = s.products.find(x => x.slug === slug)
    if (!p) throw new Error('PRODUCT_NOT_FOUND')
    if (p.stock == null) return null // untracked product: nothing to adjust
    const next = p.stock + delta
    if (next < 0) throw new Error('INSUFFICIENT_STOCK')
    p.stock = next
    return next
  }),

  // orders (newest first)
  listOrders: filter => read(s =>
    newestFirst(s.orders, o => o.createdAt).filter(
      o => (!filter?.userId || o.userId === filter.userId) && (!filter?.status || o.status === filter.status),
    )),
  getOrder: id => read(s => s.orders.find(o => o.id === id) ?? null),
  getOrderByReference: ref => read(s => s.orders.find(o => o.paymentReference === ref) ?? null),
  nextOrderId: () => write(s => {
    const highest = Math.max(s.counters.order, ...s.orders.map(o => Number(o.id.replace(/\D/g, '')) || 0))
    s.counters.order = highest + 1
    return `BL-${s.counters.order}`
  }),
  saveOrder: o => write(s => (upsert(s.orders, clone(o), x => x.id === o.id), o)),
  claimPendingOrder: o => write(s => {
    const stored = s.orders.find(x => x.id === o.id)
    if (!stored || stored.status !== 'pending') return false
    upsert(s.orders, clone(o), x => x.id === o.id)
    return true
  }),

  // users
  listUsers: () => read(s => newestFirst(s.users, u => u.createdAt)),
  getUser: id => read(s => s.users.find(u => u.id === id) ?? null),
  getUserByEmail: email => read(s => s.users.find(u => u.email === lower(email)) ?? null),
  getUserByReferralCode: code => read(s => s.users.find(u => u.referralCode.toUpperCase() === code.trim().toUpperCase()) ?? null),
  saveUser: u => write(s => {
    const saved = { ...clone(u), email: lower(u.email) }
    upsert(s.users, saved, x => x.id === u.id)
    return saved
  }),

  // marketing
  listSubscribers: () => read(s => newestFirst(s.subscribers, x => x.subscribedAt)),
  getSubscriber: email => read(s => s.subscribers.find(x => x.email === lower(email)) ?? null),
  saveSubscriber: sub => write(s => {
    const saved = { ...clone(sub), email: lower(sub.email) }
    upsert(s.subscribers, saved, x => x.email === saved.email)
    return saved
  }),
  listDiscounts: () => read(s => s.discounts),
  getDiscount: code => read(s => s.discounts.find(d => d.code === code.trim().toUpperCase()) ?? null),
  saveDiscount: d => write(s => {
    const saved: Discount = { ...clone(d), code: d.code.trim().toUpperCase() }
    upsert(s.discounts, saved, x => x.code === saved.code)
    return saved
  }),
  reserveDiscount: (code, orderId) => write(s => {
    const i = s.discounts.findIndex(d => d.code === code.trim().toUpperCase())
    const { ok, next } = reserveRule(s.discounts[i] ?? null, orderId, Date.now(), DISCOUNT_HOLD_MS)
    if (next) s.discounts[i] = next
    return ok
  }),
  releaseDiscount: (code, orderId) => write(s => {
    const i = s.discounts.findIndex(d => d.code === code.trim().toUpperCase())
    const next = releaseRule(s.discounts[i] ?? null, orderId)
    if (next) s.discounts[i] = next
  }),
  redeemDiscount: (code, orderId) => write(s => {
    const i = s.discounts.findIndex(d => d.code === code.trim().toUpperCase())
    const { result, next } = redeemRule(s.discounts[i] ?? null, orderId)
    if (next) s.discounts[i] = next
    return result
  }),
  listReferrals: () => read(s => newestFirst(s.referrals, r => r.createdAt)),
  saveReferral: r => write(s => (upsert(s.referrals, clone(r), x => x.id === r.id), r)),
  listNewsletters: () => read(s => newestFirst(s.newsletters, n => n.createdAt)),
  saveNewsletter: n => write(s => (upsert(s.newsletters, clone(n), x => x.id === n.id), n)),
  deleteNewsletter: id => write(s => { s.newsletters = s.newsletters.filter(n => n.id !== id) }),

  // back-in-stock alerts + contact inbox (newest first)
  listStockAlerts: () => read(s => newestFirst(s.stockAlerts, a => a.createdAt)),
  saveStockAlert: a => write(s => {
    const saved = { ...clone(a), email: lower(a.email) }
    upsert(s.stockAlerts, saved, x => x.id === saved.id)
    return saved
  }),
  listMessages: () => read(s => newestFirst(s.messages, m => m.createdAt)),
  saveMessage: m => write(s => (upsert(s.messages, clone(m), x => x.id === m.id), m)),

  // settings
  getSettings: () => read(s => s.settings),
  saveSettings: next => write(s => { s.settings = clone(next); return next }),

  // Rate limits live outside the seeded state on purpose: short-lived counters should not land in .data/mock-db.json.
  hitRateLimit: async (key, limit, windowMs) => hitMemoryWindow((g.__belluxeMockRate ??= new Map()), key, limit, windowMs),
}

export default mockDb
