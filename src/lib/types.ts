// Shared domain types. Everything (UI, domain logic, adapters) imports from here.
import type { Item, Campaign, Photo } from './seed-data'
import type { MarketCode, MarketsInput } from './pricing/markets'

export type { Item as Product, Campaign, Photo }

export type Address = {
  line1: string
  line2?: string
  city: string
  state: string
  country: string
  phone?: string
}

/**
 * 'ready' is the store-pickup step: the order is packed and waiting at the store (pickup orders only; delivery orders use 'shipped').
 * For a pickup order 'delivered' means "collected".
 */
export type OrderStatus = 'pending' | 'paid' | 'processing' | 'ready' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'

/** How the customer gets the order. Orders saved before pickup existed have no value and are deliveries. */
export type Fulfilment = 'delivery' | 'pickup'

export type OrderLine = {
  slug: string
  name: string
  color?: string
  size?: string
  qty: number
  unitPrice: number // NGN, minor units NOT used: whole naira. Always recomputed server-side.
  image?: string
}

export type Order = {
  id: string // e.g. BL-10001
  userId: string | null // null = guest
  email: string
  name: string
  lines: OrderLine[]
  subtotal: number
  shipping: number
  discount: number
  discountCode?: string
  total: number
  status: OrderStatus
  /** Absent on older orders: treat as 'delivery'. A pickup order stores a placeholder address (see domain/checkout.ts). */
  fulfilment?: Fulfilment
  address: Address
  paymentReference?: string
  trackingNumber?: string
  carrier?: string
  stockDeducted: boolean // idempotency guard for stock
  creditUsed?: number // referral credit (NGN) applied to this order; deducted from user.rewardCredit on payment, restored on cancel/refund
  creditSettled?: boolean // idempotency guard for the credit deduction
  gift?: boolean // the customer ticked "This order is a gift" in the bag
  customerNote?: string // free-text "Order note" from the bag (distinct from history notes, which are staff-facing)
  history: { status: OrderStatus; at: string; note?: string }[]
  createdAt: string
  updatedAt: string
}

export type Role = 'customer' | 'admin'

export type User = {
  id: string
  email: string
  name: string
  role: Role
  provider: 'password' | 'google'
  emailVerified: boolean
  referralCode: string
  referredBy?: string // referralCode of referrer
  firstOrderDiscountAvailable: boolean // 5% newsletter/first-order cue
  rewardCredit: number // NGN credit earned from referrals
  addresses: Address[]
  createdAt: string
  /** Set once the welcome email went out, so a repeat sign-in never sends it twice. */
  welcomeSentAt?: string
  /** When the last verification email went out (ISO). Drives the 60-second resend cooldown. */
  verificationSentAt?: string
  /** Profile picture from Google (https only), refreshed on each Google sign-in. Password accounts have none. */
  photoUrl?: string
  /** The market the customer last picked while signed in, so it follows them across devices. */
  market?: MarketCode
  // Admin two-factor sign-in (src/lib/domain/mfa.ts). NEVER send these to the browser: strip them with withoutMfa().
  /** Authenticator secret, AES-256-GCM encrypted (`iv.tag.ciphertext`). Only server code decrypts it. */
  totpSecret?: string
  /** Set when the admin confirmed their first code. A secret without this is not an enrolment. */
  totpEnabledAt?: string
  /** Step counter of the last accepted code; a code for this step or an older one is refused (replay protection). */
  totpLastStep?: number
  /** sha256 hex of each unused single-use recovery code. */
  totpRecoveryHashes?: string[]
  /** Wrong codes in the current 10-minute window, and when that window began (ISO). */
  totpFailCount?: number
  totpFailAt?: string
  /** After 5 wrong codes in 10 minutes: no code is accepted until this moment (ISO). */
  totpLockedUntil?: string
}

export type Subscriber = {
  email: string
  source: 'popup' | 'footer' | 'checkout' | 'admin'
  discountCode?: string
  subscribedAt: string
  unsubscribed: boolean
}

export type Discount = {
  code: string
  type: 'percent' | 'fixed'
  value: number // percent (5) or fixed NGN
  email?: string // locked to this email when set
  singleUse: boolean
  firstOrderOnly: boolean
  redeemed: boolean
  redeemedByOrder?: string
  /** A single-use code is held by one unpaid order at a time (released on cancel, expires after an hour). */
  reservedBy?: string
  reservedAt?: string
  expiresAt?: string
  source: 'newsletter' | 'referral' | 'manual'
}

export type Referral = {
  id: string
  referrerId: string
  referredUserId: string
  rewarded: boolean
  rewardAmount: number
  orderId?: string
  createdAt: string
}

export type Newsletter = {
  id: string
  subject: string
  preview?: string
  body: string // simple HTML
  status: 'draft' | 'sent'
  sentAt?: string
  recipientCount?: number
  createdAt: string
}

export type EmailKind =
  | 'welcome' | 'verify' | 'password-reset' | 'newsletter-welcome' | 'newsletter'
  | 'order-confirmed' | 'order-ready' | 'order-shipped' | 'order-delivered' | 'order-cancelled' | 'low-stock'
  | 'back-in-stock' | 'contact-message' | 'admin-new-order'

export type StockAlert = {
  id: string
  email: string
  slug: string
  color?: string
  size?: string
  createdAt: string
  notified: boolean
}

export type ContactMessage = {
  id: string
  name: string
  email: string
  subject?: string
  message: string
  read: boolean
  createdAt: string
}

export type Email = {
  id: string
  to: string
  subject: string
  html: string
  text: string
  kind: EmailKind
  sentAt: string
}

export type Session = { userId: string; email: string; name: string; role: Role }

export type StoreSettings = {
  shippingLagos: number // NGN, delivery within Lagos state
  shippingNigeria: number // NGN, every other Nigerian state
  /** Shown to buyers outside Nigeria (international delivery is quoted by email, not sold at checkout). */
  internationalNote: string
  freeShippingThreshold: number // NGN, Nigerian zones only; <= 0 = no free-shipping offer
  newsletterDiscountPercent: number // 5
  referralReward: number // NGN credit for both sides
  supportEmail: string
  /** Instagram profile the "In the field" photos and the footer icon link to. */
  instagramUrl?: string
  /** Home-page video: YouTube, Vimeo, Instagram reel/post, or a direct video file. Empty hides the section. */
  homeVideoUrl?: string
  /** Store pickup at checkout (free). Off hides the option. */
  pickupEnabled: boolean
  /** Where customers collect, shown at checkout and in emails. Empty = "we will confirm the address by email". */
  pickupAddress: string
  /** The opening hours as one readable line, written by the admin from `pickupSchedule` ("Monday to Saturday, 10:00 AM to 6:00 PM"). Empty = not shown. */
  pickupHours: string
  /** What the admin picked: weekdays (0 = Sunday) and 24-hour "HH:MM" times. `pickupHours` is derived from it. */
  pickupSchedule?: PickupSchedule | null
  /** Which markets are on and how each one sells (Admin > Market settings). Read it through `normalizeMarkets`. */
  markets?: MarketsInput
  /**
   * Online orders are paused (Admin > Settings). Prices are replaced by "Price soon", nothing can be added to the bag, checkout
   * shows a notice and the server refuses new orders. The stored prices are untouched. Absent = orders are open.
   */
  ordersPaused?: boolean
}

export type PickupSchedule = { days: number[]; opens: string; closes: string }

/**
 * A curated outfit for the Lookbook. `products` are existing product slugs (in display order), so prices, photos,
 * sizes and stock always come from the catalogue and are never copied here.
 */
export type Look = {
  slug: string
  title: string
  note?: string
  /** Optional editorial photo shown above the pieces. Without one the pieces' own photos make the collage. */
  image: Photo | null
  products: string[]
  published: boolean
  /** Lower comes first. */
  position: number
}
