# Mock-first contract (shared by all build agents)

Read `src/lib/types.ts` and `src/lib/services/contracts.ts` + `src/lib/services/index.ts` first. They are the contract. Do not change them without a strong reason; if you must add a field or method, add it additively and say so in your final report.

## Rules for everyone
- This is Next.js 16 with breaking changes. Before writing any Next code read the relevant guide in `node_modules/next/dist/docs/` (params are async, etc.).
- Leave all Payload and Figma code and files alone (`src/app/(payload)`, `@payloadcms/*`, `.figma`, `make-*` libs, `next.config.ts` preview config). Do not delete them.
- Styling: Tailwind v4 utilities plus the existing look of the site. Match the existing design language; read the neighbouring components before writing UI.
- Do not install npm packages. Use only what is in `package.json`.
- No secrets. Live adapters read `process.env.*` on the server only.
- Prices are whole naira (NGN). Never trust client prices; recompute from `Db`.
- Stay inside the files you own (listed in your task). If you need something from another area, import it by the agreed name below; it is being written in parallel.
- Run `npx tsc --noEmit` at the end (use `node_modules/.bin/tsc` via PowerShell if bash lacks node). Fix errors in YOUR files only; report errors in others' files. Do not run `next build` or start servers (a dev server is already running).
- Mutations go through server actions or route handlers. After any admin write that changes storefront content call `revalidatePath('/', 'layout')`.

## Agreed module API (domain layer, owned by the Domain agent)
All in `src/lib/domain/`. All server-only (import `'server-only'` is NOT installed; just do not import from client components).

```ts
// pricing.ts
quote(input: { lines: {slug:string; color?:string; size?:string; qty:number}[]; discountCode?: string; email?: string; userId?: string | null })
  : Promise<{ ok: true; lines: OrderLine[]; subtotal: number; shipping: number; discount: number; discountCode?: string; total: number }
          | { ok: false; error: string }>
// checkout.ts
placeOrder(input: { lines: {slug,color?,size?,qty}[]; email: string; name: string; address: Address; discountCode?: string; userId?: string|null; origin: string })
  : Promise<{ ok: true; orderId: string; checkoutUrl: string } | { ok: false; error: string; fieldErrors?: Record<string,string> }>
  // validates, quotes, checks stock (does not deduct), creates pending Order, calls Payments.initialize
handlePaymentEvent(e: { type: 'charge.success'|'charge.failed'|'refund'; reference: string; amount: number }): Promise<void>
  // IDEMPOTENT. success: status->paid, deduct stock once (stockDeducted guard), redeem discount, referral reward, send order-confirmed email, low-stock alert
confirmPaymentByReference(reference: string): Promise<Order | null>  // callback page: Payments.verify then handlePaymentEvent
// orders.ts
setOrderStatus(id: string, status: OrderStatus, opts?: { trackingNumber?: string; carrier?: string; note?: string }): Promise<{ ok: true; order: Order } | { ok: false; error: string }>
  // validates allowed transitions, appends history, sends shipped/delivered/cancelled emails, restores stock on cancel/refund
// discounts.ts
validateDiscount(code: string, ctx: { email?: string; userId?: string|null }): Promise<{ ok: true; discount: Discount } | { ok: false; error: string }>
// newsletter.ts
subscribe(input: { email: string; source: Subscriber['source'] }): Promise<{ ok: true; code?: string; already?: boolean } | { ok: false; error: string }>
  // creates subscriber + single-use 5% (settings.newsletterDiscountPercent) first-order code locked to email, sends newsletter-welcome email
sendNewsletter(id: string): Promise<{ ok: true; recipients: number } | { ok: false; error: string }>
// referrals.ts
applyReferralOnSignup(newUser: User, referralCode?: string): Promise<void>
getReferralSummary(userId: string): Promise<{ code: string; link: string; referred: number; rewarded: number; credit: number }>
// stats.ts
getDashboardStats(): Promise<{ revenue:{today:number;week:number;month:number;all:number}; orders:{today:number;week:number;month:number;all:number}; aov:number; byStatus: Record<OrderStatus,number>; topProducts:{slug:string;name:string;units:number;revenue:number}[]; lowStock:{slug:string;name:string;stock:number}[]; subscribers:number; newCustomers:number; daily:{date:string;revenue:number;orders:number}[] /* last 30 days */ }>
// emails (src/lib/emails/): render(kind, data) -> { subject, html, text } ; send via getMail()
```

## Routes (owned by the Domain agent unless noted)
- `POST /api/checkout` -> placeOrder. JSON in, JSON out.
- `POST /api/payments/webhook` -> Payments.parseWebhook then handlePaymentEvent. Returns 200 fast.
- `GET /api/payments/callback?reference=` -> confirmPaymentByReference then redirect to `/order-confirmation?order=<id>`.
- `POST /api/newsletter` -> subscribe.
- Mock payment page `GET /dev/pay?reference=...&amount=...` (owned by the Services agent): shows "Pay successfully" / "Fail payment" buttons; success posts a mock webhook event to `/api/payments/webhook` then redirects to the callback URL.

## Auth
Mock session cookie name: `bl_session`. Mock accounts seeded: `admin@belluxe.test` / `admin1234` (role admin) and `customer@belluxe.test` / `customer1234`. Page routes: `/login`, `/signup`, `/forgot-password` (owned by the Storefront agent). Admin guarded by `Auth.requireAdmin()`.
