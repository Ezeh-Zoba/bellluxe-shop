// Seed for the MOCK database. Everything the mock Db starts with lives here: the
// catalog (from seed-data.ts, with stock and naira prices), store settings, the two
// mock accounts, sample orders and the marketing data behind the admin pages.
//
// Bump SEED_VERSION whenever this file changes shape or content. A stale
// .data/mock-db.json is then discarded and re-seeded automatically.
import { products as catalogSeed, edits as campaignSeed } from '../../seed-data'
import { shippingFor, shippingZone } from '../../shipping'
import type {
  Address, Campaign, ContactMessage, Discount, Look, Newsletter, Order, OrderLine, OrderStatus, Product,
  Referral, StockAlert, StoreSettings, Subscriber, User,
} from '../../types'

export const SEED_VERSION = 3

/** Mock sign-in credentials (see docs/mock-contract.md). Passwords are hashed by auth/mock.ts. */
export const MOCK_ACCOUNTS = [
  { id: 'u_admin', email: 'admin@belluxe.test', password: 'admin1234' },
  { id: 'u_customer', email: 'customer@belluxe.test', password: 'customer1234' },
] as const

export type MockState = {
  products: Product[]
  campaigns: Campaign[]
  looks: Look[]
  orders: Order[]
  users: User[]
  subscribers: Subscriber[]
  discounts: Discount[]
  referrals: Referral[]
  newsletters: Newsletter[]
  /** Added in round 2. Older persisted files lack them; db/mock.ts fills them in on load. */
  stockAlerts: StockAlert[]
  messages: ContactMessage[]
  settings: StoreSettings
  /** Highest order number handed out so far (BL-10001 style ids). */
  counters: { order: number }
}

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------
// seed-data.ts carries the USD placeholder prices from the original store (119.99,
// 40, 55 ...). The contract says money is whole naira, and the default shipping
// numbers (4,000 Lagos, 6,000 rest of Nigeria, free over 150,000) only make sense in naira, so the MOCK seed
// scales those placeholders: 119.99 -> 120,000. This is a mock-only convenience; real
// prices are entered in the admin. Set MOCK_PRICE_SCALE=1 to keep the raw numbers.
export const seedPriceScale = (): number => {
  const n = Number(process.env.MOCK_PRICE_SCALE)
  return Number.isFinite(n) && n > 0 ? n : 1000
}
const toNaira = (n: number, scale: number) => (scale === 1 ? n : Math.round((n * scale) / 500) * 500)

// ---------------------------------------------------------------------------
// Time helpers
// ---------------------------------------------------------------------------
const MIN = 60_000
const DAY = 24 * 60 * MIN
const iso = (ms: number) => new Date(ms).toISOString()

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------
// seed-data.ts leaves stock empty on purpose. The mock gives the AVAILABLE pieces
// realistic counts, including one low-stock piece and one sold-out piece that is
// still listed, so every stock state in the UI can be seen. Archive pieces stay at 0.
const STOCK: Record<string, number> = {
  'belluxe-studios': 18,
  'belluxe-studios-2': 9,
  'blx-stripe-rugby-polo': 2, // low stock
  'lightweight-cotton-bucket-hat': 14,
  'snapback-hat': 0, // sold out
}

function seedCatalog(scale: number): Product[] {
  return structuredClone(catalogSeed).map(p => ({
    ...p,
    price: toNaira(p.price, scale),
    previousPrice: p.previousPrice == null ? p.previousPrice : toNaira(p.previousPrice, scale),
    stock: p.availability === 'available' ? (STOCK[p.slug] ?? 12) : (p.stock ?? 0),
  }))
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
/** Also the fallback the Firestore adapter uses until settings are saved for the first time. */
export const defaultSettings = (): StoreSettings => ({
  shippingLagos: 4000,
  shippingNigeria: 6000,
  internationalNote: 'International delivery is quoted by email. Write to us with your address and the items you want and we will send a shipping quote.',
  freeShippingThreshold: 150000,
  newsletterDiscountPercent: 5,
  referralReward: 2000,
  supportEmail: 'belluxemedia@gmail.com',
  instagramUrl: 'https://www.instagram.com/__belluxe',
  homeVideoUrl: '',
  pickupEnabled: true,
  pickupAddress: '',
  pickupHours: '',
})

/**
 * Fill in settings fields an older store lacks. Pre-zones data had a single `shippingFlat`: it becomes the
 * rest-of-Nigeria rate and Lagos gets its default. Safe to call on current settings (returns an equal copy).
 */
export function normalizeSettings(raw: Partial<StoreSettings> & { shippingFlat?: number }): StoreSettings {
  const { shippingFlat, ...rest } = raw
  const base = defaultSettings()
  const next: StoreSettings = { ...base, ...rest }
  if (typeof rest.shippingNigeria !== 'number' && typeof shippingFlat === 'number') next.shippingNigeria = shippingFlat
  return next
}

// ---------------------------------------------------------------------------
// Lookbook
// ---------------------------------------------------------------------------
/** Sample outfits over the sample catalogue. Admin -> Looks edits them; a real store replaces these with its own. */
export function seedLooks(): Look[] {
  const look = (position: number, slug: string, title: string, note: string, products: string[]): Look => ({ slug, title, note, image: null, products, published: true, position })
  return [
    look(0, 'studio-night', 'Studio Night', 'A heavy graphic tee with a red snapback. Loud on top, easy everywhere else.', ['belluxe-studios', 'snapback-hat']),
    look(1, 'rugby-sunday', 'Rugby Sunday', 'Striped rugby polo, relaxed bucket hat. Weekend structure without trying.', ['blx-stripe-rugby-polo', 'lightweight-cotton-bucket-hat']),
    look(2, 'edition-two', 'Edition Two', 'The Edition 02 tee, finished with a cap and a bucket hat for range.', ['belluxe-studios-2', 'snapback-hat', 'lightweight-cotton-bucket-hat']),
  ]
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
const ADMIN_CODE = 'BLXADMIN'
export const CUSTOMER_CODE = 'AMARA7K2'

const place = (line1: string, city: string, state: string, phone: string): Address =>
  ({ line1, city, state, country: 'Nigeria', phone })

function seedUsers(now: number): User[] {
  const base = { provider: 'password' as const, emailVerified: true, firstOrderDiscountAvailable: false, rewardCredit: 0 }
  return [
    { ...base, id: 'u_admin', email: 'admin@belluxe.test', name: 'Belluxe Admin', role: 'admin', referralCode: ADMIN_CODE, addresses: [], createdAt: iso(now - 90 * DAY) },
    {
      ...base, id: 'u_customer', email: 'customer@belluxe.test', name: 'Amara Okafor', role: 'customer', referralCode: CUSTOMER_CODE,
      rewardCredit: 2000, addresses: [place('14 Admiralty Way, Lekki Phase 1', 'Lagos', 'Lagos', '+234 803 555 0142')], createdAt: iso(now - 45 * DAY),
    },
    { ...base, id: 'u_chioma', email: 'chioma.eze@example.com', name: 'Chioma Eze', role: 'customer', referralCode: 'CHIOMA3X', addresses: [place('5 Gana Street, Maitama', 'Abuja', 'FCT', '+234 805 555 0102')], createdAt: iso(now - 27 * DAY) },
    {
      ...base, id: 'u_kelechi', email: 'kelechi.anya@example.com', name: 'Kelechi Anya', role: 'customer', referralCode: 'KELE9M4P',
      referredBy: CUSTOMER_CODE, rewardCredit: 2000, addresses: [place('9 Ogui Road', 'Enugu', 'Enugu', '+234 807 555 0108')], createdAt: iso(now - 9 * DAY),
    },
    {
      ...base, id: 'u_ngozi', email: 'ngozi.umeh@example.com', name: 'Ngozi Umeh', role: 'customer', referralCode: 'NGOZI6T8',
      referredBy: CUSTOMER_CODE, firstOrderDiscountAvailable: true, addresses: [], createdAt: iso(now - 2 * DAY),
    },
  ]
}

/** One seeded account by id (auth/mock.ts uses this to create a mock account on demand when only auth is mocked). */
export const seedUser = (id: string): User | undefined => seedUsers(Date.now()).find(u => u.id === id)

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
type Buyer = { userId: string | null; name: string; email: string }
type Spot = Pick<Address, 'line1' | 'city' | 'state' | 'phone'>
type Want = { slug: string; qty: number; size?: string; color?: string }
type Spec = { daysAgo: number; status: OrderStatus; buyer: Buyer; to: Spot; items: Want[]; code?: string }

const guest = (name: string, email: string): Buyer => ({ userId: null, name, email })
const AMARA: Buyer = { userId: 'u_customer', name: 'Amara Okafor', email: 'customer@belluxe.test' }

// Oldest first: array position + 10001 is the order number.
const ORDER_SPECS: Spec[] = [
  { daysAgo: 28.2, status: 'delivered', buyer: guest('Tunde Bakare', 'tunde.bakare@example.com'), to: { line1: '27 Allen Avenue, Ikeja', city: 'Lagos', state: 'Lagos', phone: '+234 803 555 0101' }, items: [{ slug: 'belluxe-studios', qty: 1, size: 'L' }, { slug: 'lightweight-cotton-bucket-hat', qty: 1 }] },
  { daysAgo: 25.4, status: 'delivered', buyer: { userId: 'u_chioma', name: 'Chioma Eze', email: 'chioma.eze@example.com' }, to: { line1: '5 Gana Street, Maitama', city: 'Abuja', state: 'FCT', phone: '+234 805 555 0102' }, items: [{ slug: 'belluxe-studios-2', qty: 1, size: 'M' }], code: 'WELCOME5-CHIO' },
  { daysAgo: 21.1, status: 'delivered', buyer: guest('Ifeanyi Obi', 'ifeanyi.obi@example.com'), to: { line1: '12 Aba Road', city: 'Port Harcourt', state: 'Rivers', phone: '+234 802 555 0103' }, items: [{ slug: 'snapback-hat', qty: 1 }] },
  { daysAgo: 18.3, status: 'delivered', buyer: AMARA, to: { line1: '14 Admiralty Way, Lekki Phase 1', city: 'Lagos', state: 'Lagos', phone: '+234 803 555 0142' }, items: [{ slug: 'blx-stripe-rugby-polo', qty: 1, size: 'L', color: 'Blue & Cream' }, { slug: 'snapback-hat', qty: 1 }] },
  { daysAgo: 14.6, status: 'cancelled', buyer: guest('Zainab Bello', 'zainab.bello@example.com'), to: { line1: '3 Bompai Road', city: 'Kano', state: 'Kano', phone: '+234 809 555 0104' }, items: [{ slug: 'lightweight-cotton-bucket-hat', qty: 2 }] },
  { daysAgo: 10.2, status: 'refunded', buyer: guest('Bola Adewale', 'bola.adewale@example.com'), to: { line1: '21 Ring Road', city: 'Ibadan', state: 'Oyo', phone: '+234 806 555 0105' }, items: [{ slug: 'belluxe-studios', qty: 2, size: 'XL' }] },
  { daysAgo: 7.4, status: 'shipped', buyer: AMARA, to: { line1: '14 Admiralty Way, Lekki Phase 1', city: 'Lagos', state: 'Lagos', phone: '+234 803 555 0142' }, items: [{ slug: 'belluxe-studios', qty: 1, size: 'M' }] },
  { daysAgo: 3.1, status: 'processing', buyer: { userId: 'u_kelechi', name: 'Kelechi Anya', email: 'kelechi.anya@example.com' }, to: { line1: '9 Ogui Road', city: 'Enugu', state: 'Enugu', phone: '+234 807 555 0108' }, items: [{ slug: 'blx-stripe-rugby-polo', qty: 1, size: 'M', color: 'Black & White' }, { slug: 'lightweight-cotton-bucket-hat', qty: 1 }] },
  { daysAgo: 0.22, status: 'paid', buyer: guest('Temi Adeyemi', 'temi.adeyemi@example.com'), to: { line1: '8 Oke-Ilewo Street', city: 'Abeokuta', state: 'Ogun', phone: '+234 810 555 0109' }, items: [{ slug: 'belluxe-studios-2', qty: 1, size: 'S' }] },
  { daysAgo: 0.03, status: 'pending', buyer: guest('Seun Balogun', 'seun.balogun@example.com'), to: { line1: '30 Awolowo Road, Ikoyi', city: 'Lagos', state: 'Lagos', phone: '+234 811 555 0110' }, items: [{ slug: 'snapback-hat', qty: 1 }, { slug: 'lightweight-cotton-bucket-hat', qty: 1 }] },
]

// Minutes after the order was placed that each status was reached.
const CHAIN: { status: OrderStatus; after: number; note?: string }[] = [
  { status: 'pending', after: 0 },
  { status: 'paid', after: 3, note: 'Payment confirmed' },
  { status: 'processing', after: 360, note: 'Order is being prepared' },
  { status: 'shipped', after: 1800 },
  { status: 'delivered', after: 4320, note: 'Delivered' },
]

const CARRIER = 'GIG Logistics'
const fakeSuffix = (n: number) => ((n * 2654435761) >>> 0).toString(16).slice(0, 6).padStart(6, '0')

function seedOrders(now: number, products: Product[], settings: StoreSettings): Order[] {
  const bySlug = new Map(products.map(p => [p.slug, p]))
  return ORDER_SPECS.map((spec, i): Order => {
    const num = 10001 + i
    const id = `BL-${num}`
    const createdMs = now - Math.round(spec.daysAgo * DAY)

    const lines: OrderLine[] = spec.items.map(w => {
      const p = bySlug.get(w.slug)
      if (!p) throw new Error(`mock seed: unknown product ${w.slug}`)
      return { slug: p.slug, name: p.name, color: w.color, size: w.size, qty: w.qty, unitPrice: p.price, image: p.photos[0]?.url }
    })
    const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0)
    const shipping = shippingFor(shippingZone({ country: 'Nigeria', state: spec.to.state }), subtotal, settings) ?? 0
    const discount = spec.code ? Math.round((subtotal * settings.newsletterDiscountPercent) / 100) : 0

    const tracking = spec.status === 'shipped' || spec.status === 'delivered' ? `GIGL-${40000000 + i * 7919}` : undefined
    const at = (after: number) => iso(createdMs + after * MIN)
    let history: Order['history']
    if (spec.status === 'cancelled') {
      history = [{ status: 'pending', at: at(0) }, { status: 'cancelled', at: at(120), note: 'Payment was not completed. Cancelled by the store.' }]
    } else if (spec.status === 'refunded') {
      history = [...CHAIN.slice(0, 3).map(c => ({ status: c.status, at: at(c.after), note: c.note })), { status: 'refunded' as const, at: at(1800), note: 'Refund issued: customer asked for a different size.' }]
    } else {
      const upTo = CHAIN.findIndex(c => c.status === spec.status)
      history = CHAIN.slice(0, upTo + 1).map(c => ({
        status: c.status, at: at(c.after),
        note: c.status === 'shipped' ? `Dispatched with ${CARRIER}. Tracking ${tracking}` : c.note,
      }))
    }

    const paidThrough = ['paid', 'processing', 'ready', 'shipped', 'delivered'].includes(spec.status)
    return {
      id,
      userId: spec.buyer.userId,
      email: spec.buyer.email,
      name: spec.buyer.name,
      lines,
      subtotal,
      shipping,
      discount,
      discountCode: spec.code,
      total: subtotal + shipping - discount,
      status: spec.status,
      address: { line1: spec.to.line1, city: spec.to.city, state: spec.to.state, country: 'Nigeria', phone: spec.to.phone },
      paymentReference: `MOCK-${id}-${fakeSuffix(num)}`,
      trackingNumber: tracking,
      carrier: tracking ? CARRIER : undefined,
      stockDeducted: paidThrough,
      history,
      createdAt: iso(createdMs),
      updatedAt: history[history.length - 1].at,
    }
  })
}

// ---------------------------------------------------------------------------
// Marketing: subscribers, discount codes, referrals, newsletters
// ---------------------------------------------------------------------------
const SUBSCRIBERS: [email: string, source: Subscriber['source'], daysAgo: number, unsubscribed?: boolean][] = [
  ['customer@belluxe.test', 'footer', 40],
  ['tunde.bakare@example.com', 'popup', 29],
  ['chioma.eze@example.com', 'popup', 26],
  ['ifeanyi.obi@example.com', 'checkout', 21],
  ['ada.nwosu@example.com', 'popup', 17],
  ['zainab.bello@example.com', 'popup', 15],
  ['bola.adewale@example.com', 'footer', 12, true],
  ['kelechi.anya@example.com', 'popup', 10],
  ['femi.coker@example.com', 'footer', 6],
  ['ngozi.umeh@example.com', 'popup', 2],
  ['temi.adeyemi@example.com', 'popup', 1],
  ['seun.balogun@example.com', 'popup', 0.03],
]

const newsletterCode = (email: string) =>
  `WELCOME5-${email.split('@')[0].replace(/[^a-z]/gi, '').slice(0, 4).toUpperCase().padEnd(4, 'X')}`

function seedMarketing(now: number, orders: Order[], settings: StoreSettings) {
  const subscribers: Subscriber[] = []
  const discounts: Discount[] = []
  for (const [email, source, daysAgo, unsubscribed] of SUBSCRIBERS) {
    const code = newsletterCode(email)
    const used = orders.find(o => o.discountCode === code)
    subscribers.push({ email, source, discountCode: code, subscribedAt: iso(now - Math.round(daysAgo * DAY)), unsubscribed: !!unsubscribed })
    discounts.push({
      code, type: 'percent', value: settings.newsletterDiscountPercent, email,
      singleUse: true, firstOrderOnly: true, redeemed: !!used, redeemedByOrder: used?.id, source: 'newsletter',
    })
  }
  discounts.push({
    code: 'STUDIO10', type: 'percent', value: 10, singleUse: false, firstOrderOnly: false,
    redeemed: false, expiresAt: iso(now + 60 * DAY), source: 'manual',
  })
  return { subscribers, discounts }
}

function seedReferrals(now: number): Referral[] {
  return [
    { id: 'ref_1', referrerId: 'u_customer', referredUserId: 'u_kelechi', rewarded: true, rewardAmount: 2000, orderId: 'BL-10008', createdAt: iso(now - 9 * DAY) },
    { id: 'ref_2', referrerId: 'u_customer', referredUserId: 'u_ngozi', rewarded: false, rewardAmount: 0, createdAt: iso(now - 2 * DAY) },
  ]
}

function seedNewsletters(now: number): Newsletter[] {
  return [
    {
      id: 'nl_1', subject: 'Welcome to Belluxe Studios', preview: 'Knowledge is power. Meet the studio.',
      body: '<h1>Welcome to the studio</h1><p>Thank you for joining Belluxe Studios. New pieces, early access and studio notes land here first.</p><p>Knowledge is power.</p>',
      status: 'sent', sentAt: iso(now - 18 * DAY), recipientCount: 8, createdAt: iso(now - 19 * DAY),
    },
    {
      id: 'nl_2', subject: 'The headwear drop', preview: 'Bucket hats and snapbacks are back in the studio.',
      body: '<h1>The headwear drop</h1><p>Lightweight cotton bucket hats and snapbacks, back in the studio this week.</p>',
      status: 'draft', createdAt: iso(now - 2 * DAY),
    },
  ]
}

/** Two "tell me when it is back" requests for the sold-out snapback hat (a one-size product, so no color/size). */
export function seedStockAlerts(now: number): StockAlert[] {
  return [
    { id: 'sa_1', email: 'ada.nwosu@example.com', slug: 'snapback-hat', createdAt: iso(now - 3 * DAY), notified: false },
    { id: 'sa_2', email: 'femi.coker@example.com', slug: 'snapback-hat', createdAt: iso(now - 1 * DAY), notified: false },
  ]
}

export function seedMessages(now: number): ContactMessage[] {
  return [
    {
      id: 'msg_1', name: 'Adaeze Nnamdi', email: 'adaeze.nnamdi@example.com', subject: 'Sizing for the rugby polo',
      message: 'Hello, I am between a M and an L. Does the Blue & Cream rugby polo run slim? I would like to order before the weekend.',
      read: false, createdAt: iso(now - 0.4 * DAY),
    },
    {
      id: 'msg_2', name: 'Tunde Bakare', email: 'tunde.bakare@example.com', subject: 'Delivery to Port Harcourt',
      message: 'Thank you for my last order, it arrived well packed. How long does delivery to Port Harcourt usually take?',
      read: true, createdAt: iso(now - 5 * DAY),
    },
  ]
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------
export function buildSeed(now: number = Date.now()): MockState {
  const settings = defaultSettings()
  const products = seedCatalog(seedPriceScale())
  const orders = seedOrders(now, products, settings)
  const { subscribers, discounts } = seedMarketing(now, orders, settings)
  return {
    products,
    campaigns: structuredClone(campaignSeed),
    looks: seedLooks(),
    orders,
    users: seedUsers(now),
    subscribers,
    discounts,
    referrals: seedReferrals(now),
    newsletters: seedNewsletters(now),
    stockAlerts: seedStockAlerts(now),
    messages: seedMessages(now),
    settings,
    counters: { order: 10000 + orders.length },
  }
}
