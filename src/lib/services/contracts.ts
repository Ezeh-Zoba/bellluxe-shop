// Service interfaces. UI + domain code depend ONLY on these. Each has a mock and a live adapter.
import type {
  Product, Campaign, Order, OrderStatus, User, Subscriber, Discount, Referral,
  Newsletter, Email, Session, StoreSettings, StockAlert, ContactMessage, Look,
} from '../types'

export interface Storage {
  /** Stores a file and returns a URL usable in <img src> / next/image (relative or absolute). */
  put(input: { name: string; contentType: string; data: Uint8Array }): Promise<{ url: string }>
}

export type Mode = 'mock' | 'live'

export interface Db {
  // catalog
  listProducts(): Promise<Product[]>
  getProduct(slug: string): Promise<Product | null>
  saveProduct(p: Product): Promise<Product>
  deleteProduct(slug: string): Promise<void>
  listCampaigns(): Promise<Campaign[]>
  saveCampaign(c: Campaign): Promise<Campaign>
  deleteCampaign(slug: string): Promise<void>
  /** Lookbook outfits (products are referenced by slug). Sorted by `position`. */
  listLooks(): Promise<Look[]>
  saveLook(l: Look): Promise<Look>
  deleteLook(slug: string): Promise<void>
  /** Atomic. Positive or negative delta. Throws Error('INSUFFICIENT_STOCK') if it would go below 0.
   *  Products with stock === null/undefined are untracked: no-op, returns null. */
  adjustStock(slug: string, delta: number): Promise<number | null>
  // orders
  listOrders(filter?: { userId?: string; status?: OrderStatus }): Promise<Order[]>
  getOrder(id: string): Promise<Order | null>
  getOrderByReference(ref: string): Promise<Order | null>
  nextOrderId(): Promise<string>
  saveOrder(o: Order): Promise<Order>
  /**
   * The pending -> paid claim. Writes `o` only if the STORED order is still pending and returns true; returns false
   * (writing nothing) if another event already moved it. Atomic, so a webhook and a callback landing on two server
   * instances cannot both win.
   */
  claimPendingOrder(o: Order): Promise<boolean>
  // users
  listUsers(): Promise<User[]>
  getUser(id: string): Promise<User | null>
  getUserByEmail(email: string): Promise<User | null>
  getUserByReferralCode(code: string): Promise<User | null>
  saveUser(u: User): Promise<User>
  // marketing
  listSubscribers(): Promise<Subscriber[]>
  getSubscriber(email: string): Promise<Subscriber | null>
  saveSubscriber(s: Subscriber): Promise<Subscriber>
  listDiscounts(): Promise<Discount[]>
  getDiscount(code: string): Promise<Discount | null>
  saveDiscount(d: Discount): Promise<Discount>
  /** Single-use codes. Each is ONE atomic step (a transaction on Firestore), so two orders can never both get a code. */
  reserveDiscount(code: string, orderId: string): Promise<boolean>
  releaseDiscount(code: string, orderId: string): Promise<void>
  redeemDiscount(code: string, orderId: string): Promise<'redeemed' | 'taken' | 'missing'>
  listReferrals(): Promise<Referral[]>
  saveReferral(r: Referral): Promise<Referral>
  listNewsletters(): Promise<Newsletter[]>
  saveNewsletter(n: Newsletter): Promise<Newsletter>
  deleteNewsletter(id: string): Promise<void>
  // back-in-stock alerts + contact inbox
  listStockAlerts(): Promise<StockAlert[]>
  saveStockAlert(a: StockAlert): Promise<StockAlert>
  listMessages(): Promise<ContactMessage[]>
  saveMessage(m: ContactMessage): Promise<ContactMessage>
  // settings
  getSettings(): Promise<StoreSettings>
  saveSettings(s: StoreSettings): Promise<StoreSettings>
  /**
   * Fixed-window rate limit shared by every server instance (a Firestore document per hashed key and window).
   * Counts this call as one hit: ok is false once more than `limit` hits land in the same `windowMs` window.
   */
  hitRateLimit(key: string, limit: number, windowMs: number): Promise<{ ok: boolean; remaining: number; retryAfterSec: number }>
}

export interface Auth {
  /** Server-side: current session from the request cookie, or null. */
  getSession(): Promise<Session | null>
  /** Throws redirect('/login') style error via next/navigation when missing. */
  requireUser(): Promise<Session>
  requireAdmin(): Promise<Session>
  signUp(input: { email: string; password: string; name: string; referralCode?: string }): Promise<{ ok: true } | { ok: false; error: string }>
  signIn(input: { email: string; password: string }): Promise<{ ok: true } | { ok: false; error: string }>
  /** Mock: signs in a fake Google account. Live: verifies a Firebase ID token produced by the client SDK. */
  signInWithGoogle(input?: { idToken?: string; email?: string; name?: string }): Promise<{ ok: true } | { ok: false; error: string }>
  signOut(): Promise<void>
  requestPasswordReset(email: string): Promise<void>
  /**
   * Emails a verification link to the signed-in user (`ok` with alreadyVerified when there is nothing to do). Refuses a
   * repeat inside 60 seconds. Never blocks sign-in or checkout: unverified accounts work normally.
   */
  sendVerificationEmail(): Promise<{ ok: true; alreadyVerified?: boolean } | { ok: false; error: string }>
  /**
   * Whether the signed-in user's email is verified. Live: when our user document still says no, asks Firebase and
   * saves the document if Firebase says yes (call it only where the notice is shown). Mock: the document value.
   */
  syncEmailVerified(): Promise<boolean>
}

export interface Payments {
  initialize(input: { orderId: string; amount: number; email: string; callbackUrl: string }): Promise<{ reference: string; checkoutUrl: string }>
  verify(reference: string): Promise<{ status: 'success' | 'failed' | 'abandoned'; amount: number }>
  /** Verifies the signature and returns a normalised event, or null if invalid. */
  parseWebhook(rawBody: string, signature: string | null): Promise<{ type: 'charge.success' | 'charge.failed' | 'refund'; reference: string; amount: number } | null>
}

export interface Mail {
  send(input: { to: string; subject: string; html: string; text: string; kind: Email['kind'] }): Promise<void>
  /** Mock only: outbox for /dev/outbox. Live returns []. */
  outbox(): Promise<Email[]>
}
