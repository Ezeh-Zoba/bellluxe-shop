# Belluxe: multi-country pricing, currency and international checkout

**Status: proposal only. Nothing in this document has been built.** It covers Stage 1 (audit) and Stage 2 (technical proposal) of the brief. Section 9 lists the decisions the business must make before the blocked parts can be built.

Written for: the Belluxe owner, and the client who has to answer the open decisions.

Markets: Nigeria (NGN), United States (USD), Canada (CAD), United Kingdom (GBP).

---

## 1. Summary and recommendation

1. **The Nigerian shop can stay exactly as it is.** The plan is additive: existing products, orders and the Paystack flow keep working with no data migration. A product's current `price` becomes its Nigerian price, and the new market prices sit beside it.
2. **Most of the work is in the storefront, not the database.** Prices are read directly in roughly 75 places and formatted through `money()`/`cash()`/`formatNaira` in about 117 call sites, all hard-wired to naira. The refactor is mechanical but wide. A single pricing module (section 4.3) removes that duplication.
3. **International orders start as quote requests, not payments.** That matches your brief, and it is the only safe choice while payment and shipping are unconfirmed. The system records a real order with a `quoting` status, the admin sets the delivery fee, the customer receives it, and payment is confirmed by hand. Nothing is marked paid until someone verifies it.
4. **Paystack cannot charge in GBP or CAD** (section 7). Only NGN and USD are available to a Nigerian business, and USD needs extra enabling and a Zenith USD account to settle in dollars. That affects what "pay in your own currency" can honestly mean for UK and Canadian customers, so it is the biggest business decision (section 9).
5. **There are no Firebase Cloud Functions in this project.** The backend is Next.js route handlers and server actions on Vercel, with secrets in Vercel environment variables. I recommend keeping that. Adding Cloud Functions would add a second backend, and it needs the Blaze plan, which is not set up yet.

**What can be built now, with no client decision:** the market selector, the central pricing module, the product price schema, the admin pricing screens, market-aware cart and display, the quote-request flow with its emails and admin screens, and the order currency snapshot. **What is blocked:** taking real international payments, GBP/CAD charging, and courier-API shipping.

---

## 2. Audit: how the app works today

### Products and prices
- `Product` (`src/lib/seed-data.ts`, re-exported from `src/lib/types.ts`) has a single `price: number` and `previousPrice?: number` (shown crossed out). Both are whole naira. Variants carry colour, photos and sizes but no price.
- Firestore collection `products`, document id = slug. Admin saves through `src/app/(admin)/admin/[[...section]]/actions.ts`, which validates `price` as a whole number (1 to 100,000,000) and requires `previousPrice` to be higher.
- The catalogue (`getStore()` in `src/lib/store-data.ts`) is loaded for every storefront page. Catalogue pages (home, shop, product, collections, lookbook) are **statically generated**, so the server cannot read a visitor's cookie while rendering them.

### Price formatting
- `src/components/money.ts` is a hand-written `₦` formatter (chosen on purpose so server and browser print the same string and avoid hydration mismatches).
- `src/lib/emails/format.ts` has `formatNaira`/`formatNairaHtml` for emails.
- About 117 call sites across 37 files, including admin analytics and email templates.

### Cart
- The bag lives in the browser (`localStorage`, key `belluxe-bag`) and in `Storefront` state, exposed through `bag-context.tsx`. Each line holds the slug, variant index, size, quantity and a copy of the product (`p`). The displayed subtotal is computed in the browser from that copy. Because lines carry the full product, a product with all market prices attached will re-price when the market changes.
- The browser copy of the product can go stale. The server already ignores it and re-prices everything, so this is a display issue only.

### Checkout and pricing (server)
- `POST /api/checkout` calls `placeOrder()` (`src/lib/domain/checkout.ts`), which calls `quote()` (`src/lib/domain/pricing.ts`). `quote()` is already the single authority: it re-reads each product from the database, checks availability, stock, colour and size, applies shipping and discounts, and returns lines and totals. **Client prices are never trusted today**, which is the right foundation.
- Shipping is by zone (`src/lib/shipping.ts`): Lagos, rest of Nigeria, or `international`. International is currently **rejected at checkout** with "quoted by email". Free-shipping threshold, discount codes (fixed codes in NGN) and referral credit are all NGN amounts.
- Payment: the `Payments` interface (`src/lib/services/contracts.ts`) takes `amount` in whole naira and has no currency. The Paystack adapter hard-codes `currency: 'NGN'` and converts naira to kobo at the boundary. Webhook and callback are both idempotent and verify the paid amount against the order total.

### Orders
- `Order` has `lines[].unitPrice`, `subtotal`, `shipping`, `discount`, `total`, `status`, `fulfilment`, `address`. The line prices are already snapshotted at order time. **There is no `currency` or `market` field.**
- Statuses: `pending → paid → processing → shipped|ready → delivered`, plus `cancelled` and `refunded`. A manual "mark as paid" already exists (used for bank transfers).
- Admin analytics (`stats.ts`, overview, customers, orders screens) add up order totals. These would silently mix currencies once non-NGN orders exist.

### Auth, settings, email
- Firebase Auth with a mock adapter. `User` has `addresses[]` with a `country` string but no market preference. Address countries today: Nigeria, Ghana, United Kingdom, United States, Canada.
- Store-wide settings are one Firestore document, `settings/store`, with defaults merged in code (`normalizeSettings`), so new optional fields appear without any data migration.
- Emails: 14 templates in `src/lib/emails`, all formatted in naira. Mailtrap is still the sandbox.

### Infrastructure facts that shape the design
- Next.js 16 on Vercel. No `proxy.ts` (Next 16's name for middleware) exists yet. Vercel sends the visitor's country in the `x-vercel-ip-country` request header, which is the cheapest reliable geolocation.
- No Cloud Functions, no `firebase.json`. Server secrets are Vercel environment variables.
- No automated test runner. The 545-check domain harness used during development lives outside the repo.

---

## 3. Where the brief and the codebase differ

| Brief assumes | Reality | What I propose |
|---|---|---|
| Firebase Cloud Functions and Firebase secrets | Next.js route handlers and server actions; Vercel env vars | Keep the existing pattern. Same security properties, no new backend. |
| Prices can be fetched per market | One price field, whole naira | Additive `markets` map on the product (section 5). |
| Cart can recalculate | Cart holds product copies, prices read in the browser | Works, provided the product copy includes all market prices. Server stays the authority. |
| Pages can show the right currency | Catalogue pages are static | Client-side market (section 4.1), or per-market static variants (decision D8). |
| Totals can be added up | Admin analytics assume one currency | Report per currency; never add NGN to USD. |
| Discounts, credit and free-shipping threshold work | All are NGN amounts | Percent codes work everywhere. Fixed-amount codes, referral credit and the free-shipping threshold apply to the Nigerian market only unless priced per currency. |

---

## 4. Recommended architecture

### 4.1 Market detection and selection
- **Market** = `NG | US | CA | GB`. Currency follows from the market (`NGN | USD | CAD | GBP`). One market per currency keeps the model simple.
- **Resolution order** (exactly your priority list): explicit choice → saved preference → signed-in user's saved market → IP suggestion → Nigeria.
  - The choice is stored in a readable cookie `bl_market` (one year, `SameSite=Lax`, no personal data) and, for signed-in users, saved to their account so it follows them across devices.
  - `src/proxy.ts` reads `x-vercel-ip-country` once and sets a short-lived `bl_geo` suggestion cookie. It never overrides an explicit choice or a saved preference.
  - First visit from a supported country: apply the suggestion and show a small dismissible note ("Showing prices in £ for the United Kingdom. Change"). Unsupported countries fall back to Nigeria.
- A `MarketProvider` (client) exposes `useMarket()`. Because catalogue pages are static, the server-rendered HTML shows the default market and the client swaps prices on load. To avoid a flash of the wrong currency, price text renders as a fixed-width placeholder until the market is known. See D8 for the zero-flash alternative.
- **Selector UI:** a compact control with an inline SVG flag, the currency code and a chevron. Emoji flags are not used because Windows does not render them. On phones it lives in the menu drawer and the footer rather than the header, so the header stays uncluttered. The sheet lists the enabled markets with flag, country name and currency.
- **Switching market with a full bag:** the bag is kept. Prices are recomputed for the new market, and a notice lists what changed (new total, and any item not sold in that market, which is moved to "unavailable in this market" instead of being silently dropped).

### 4.2 Central market configuration
A new Firestore document, `settings/markets`, with code defaults (same pattern as `settings/store`, so nothing needs migrating):

```
markets: {
  NG: { enabled, currency: 'NGN', name, locale: 'en-NG', delivery: 'zones' | 'quote', payment: 'paystack' | 'manual', ... },
  US: { enabled, currency: 'USD', name, locale: 'en-US', delivery: 'quote', payment: 'manual' },
  CA: { ... 'CAD' ... }, GB: { ... 'GBP' ... }
}
defaultMarket: 'NG'
```
The admin "Market settings" screen edits this document. Nothing else hardcodes the list of markets or their currencies.

### 4.3 One pricing module
`src/lib/pricing/` (pure TypeScript, safe for browser and server), the only place that knows about markets and currencies:

- `priceFor(product, market)` returns `{ amount, previousAmount?, currency } | null`. `null` means not sold in that market. It never returns 0 or a converted price.
- `formatMoney(amount, currency)` with a small hand-written table for the four currencies, so server and browser agree. NGN has no decimals; USD, CAD and GBP have two. Symbols: ₦, $, CA$, £ (the code is shown next to totals at checkout, because `$` alone is ambiguous between USD and CAD).
- `lineTotal`, `subtotal`, `discountFor`, `cartTotals` for a given market.
- `isSellable(product, market)`.

Every storefront and admin screen and every email calls this module. The existing `money()` and `formatNaira` become thin wrappers over it so the Nigerian output stays byte-for-byte identical.

The server-side `quote()` is extended, not replaced: it takes a `market`, uses `priceFor`, and remains the only place a payable amount is computed.

### 4.4 Checkout and orders
- **Nigeria:** unchanged. Same `quote()`, same Paystack initialisation, same webhook, same emails and statuses.
- **US, Canada, UK:** `placeOrder()` takes the market. For a quote market it saves an order with status `quoting`, **does not initialise any payment**, and sends two emails: acknowledgement to the customer and a notification to the admin. Totals show items only, with "Delivery: to be quoted".
- **New statuses** (additive, existing transitions untouched): `quoting` (waiting for the admin to price delivery), `quoted` (quote sent, waiting for the customer to pay). Flow: `quoting → quoted → paid → processing → shipped → delivered`, with `cancelled` allowed from `quoting` and `quoted`. A manual "mark as paid" already exists and is reused; an order is only `paid` after a person has verified the payment.
- **Order snapshot:** new fields `market`, `currency`, `international` (derived), and `quote { shippingFee, note, paymentInstructions, sentAt, expiresAt }`. Orders without a `currency` are read as NGN, so every existing order stays valid. Lines already snapshot `unitPrice`; no order is ever re-priced from the live product.
- **Address rule:** the delivery country must belong to the selected market (a US-market order must ship to the US). This stops people buying at the cheaper market's price and shipping elsewhere. See D6.
- **Discounts, credit, free shipping:** percent codes work in every market. Fixed-amount codes, referral credit and the free-shipping threshold are NGN amounts today and stay Nigeria-only until per-currency amounts are defined.

### 4.5 Admin
- **Product form:** a "Market pricing" section with one row per enabled market: price, previous (sale) price, and an "Not sold in this market" switch. The existing NGN fields stay at the top and keep working. Saving one market never touches another.
- **Products list:** a filter for "Missing a price in <market>" and a column showing coverage.
- **Bulk update:** set or adjust one market's prices for selected products (for example "+5%" or "set to"), with a preview before saving.
- **Optional exchange-rate helper:** a "Suggest from NGN" button that fetches a rate and **fills the field as a suggestion only**, which the admin must edit or accept. It never overwrites a saved price, and the stored value is always an explicit number. Needs a rates source (D9); off by default.
- **Market settings:** enable or disable markets, default market, per-market delivery mode and payment method.
- **Orders:** a Market and Currency column and badge, filters for Awaiting quote, Awaiting payment, International, and a "Send quote" panel (delivery fee in the order's currency, note, payment instructions, optional expiry). Analytics split by currency.

### 4.6 Payments (modular)
- Extend the `Payments` interface with `currency`, and give `initialize` an amount in major units. Each adapter converts to its own minor units at the boundary (as Paystack does with kobo today).
- Keep the Paystack adapter for NGN. Add the ability to initialise USD **only when** USD is enabled on the Paystack account.
- Add a `manual` payment method for quote orders: the customer gets payment instructions by email and the admin marks the order paid after verifying it. No fake or mock international payment will be offered.
- Secrets stay server-only in Vercel environment variables.

### 4.7 Shipping (modular)
- A `ShippingProvider` interface with a `manual` implementation now (admin enters the fee) and room for a courier adapter later (rates, delivery estimate, tracking). The checkout asks the provider for a quote, so adding Fez, GIG or another courier later means adding one adapter.
- `trackingNumber` and `carrier` already exist on orders and are reused.

---

## 5. Data model changes (all additive)

| Where | Change | Existing data |
|---|---|---|
| `Product` | `markets?: { NG?: MarketPrice, US?: ..., CA?: ..., GB?: ... }` where `MarketPrice = { price, previousPrice?, available? }` | Untouched. When `markets.NG` is absent, `price`/`previousPrice` are the Nigerian price. |
| `Order` | `market?`, `currency?`, `international?`, `quote?`; new statuses `quoting`, `quoted` | Orders without `currency` are NGN. |
| `User` | `market?` (saved preference) | Optional. |
| `settings/markets` | New document, with code defaults | Created on first save. |
| `settings/store` | Per-market delivery notes where needed | Optional fields only. |

No existing field is renamed, retyped or deleted, so **no migration of live data is needed**, and nothing here needs a bulk update of existing documents. Prices for new markets are entered by an admin product by product, or in bulk through the admin screen.

---

## 6. Security
- The browser never supplies a price, total, currency or status. It sends product slug, variant, size, quantity and a market code. The server re-prices from the database for that market.
- The market is validated against `settings/markets` (enabled, known code). The currency is derived from the market on the server and cannot be submitted.
- Quote edits (delivery fee, payment instructions, mark paid) are admin-only and checked on the server, as every admin action already is.
- Quote and order status changes reuse the existing per-order lock, so a double click or a race cannot apply a change twice.
- The paid amount is compared to the order total **in the order's currency**; a mismatch is ignored and logged, as for naira today.
- Rate-limit the quote-request endpoint (the existing limiter is reused) and keep the honeypot and validation used by checkout.
- Admin price changes never rewrite old orders, because order lines are snapshotted.

---

## 7. Paystack: what a Nigerian merchant can and cannot do

Researched from Paystack's own pages. Please confirm the points marked ⚠ with Paystack support before relying on them, because their pricing and settlement terms change.

- **Currencies:** Paystack's [supported currencies](https://paystack.com/docs/v2/api/supported-currencies) are NGN, USD (Kenya and Nigeria only), GHS, ZAR, KES and XOF. **GBP and CAD are not listed.** A Nigerian business can therefore charge in NGN and USD, not in pounds or Canadian dollars.
- **International cards:** not on by default. The business requests it from the dashboard (Preferences) and Paystack replies within about 48 working hours, once activation and compliance requirements are complete. See [Enabling international payments](https://support.paystack.com/en/articles/2130690).
- **Settlement currency:** by default, international card payments are charged and settled in naira. ⚠ Settling in USD needs a Zenith Bank USD domiciliary account (Paystack helps open one); see the [USD settlement announcement](https://paystack.com/blog/product/new-accept-payments-in-usd) and [Zenith USD payouts](https://paystack.com/blog/product/zenith-bank-usd-settlements). Older material mentions GTBank; that appears outdated.
- **Fees:** support pages list roughly 3.9% (plus ₦100 for naira card payments) for Nigerian cards and 3.9% for USD cards. ⚠ Pages disagree on details; check the current pricing page.
- **Settlement timing for USD:** ⚠ sources disagree (older posts say 7 working days). Confirm with Paystack.

**What this means:**
- NGN: Paystack, as today.
- USD (US market): Paystack USD is possible once international payments and USD are enabled and a Zenith USD account exists. Until then, manual payment.
- GBP and CAD: **cannot be charged through Paystack.** Options are listed in D2. Showing a price in £ or CA$ but charging in dollars or naira would need clear disclosure, and I would not do it without the client's explicit agreement.

---

## 8. Plan, in stages

**Stage A: foundations (no client decision needed)**
1. Pricing module, market config, `markets` price schema, tests.
2. Market selector, cookie and proxy detection, `MarketProvider`; swap `money()`/`formatNaira` call sites onto the pricing module. Nigerian output must stay identical.
3. Admin: Market pricing on the product form, missing-price filter, bulk update, Market settings.

**Stage B: international quote flow (no payment provider needed)**
4. `quoting`/`quoted` statuses, order currency snapshot, quote-request checkout for US/CA/UK.
5. Emails: quote acknowledgement, admin notification, quote sent.
6. Admin: quote panel, order filters, per-currency analytics.

**Stage C: blocked on the business (section 9)**
7. International payment collection (USD via Paystack, or another provider).
8. Courier rate and tracking integration.

**Stage D: tests and the final report.**

I would ship Stage A, then B, as separate changes, previewing each, and deploy to production only after the Nigerian checkout has been re-run end to end on a preview.

**Tests.** There is no test runner in the repo today. I propose adding one (Vitest) and committing the pricing, quote, order-currency and payment-amount tests, so they run on every change. Mobile layout is checked by screenshots at 360 and 390 px in light and dark. Live international payment cannot be tested until D2 is decided.

---

## 9. Decisions needed from the business

| # | Decision | Why it matters | My recommendation |
|---|---|---|---|
| D1 | **Will Belluxe ship physically to the US, Canada and the UK?** Which courier (Fez, GIG, other)? | Delivery fee, estimates, tracking. | Start with manual quotes; add a courier adapter once chosen. |
| D2 | **How will international customers pay?** Options: (a) bank transfer or Wise into a USD/GBP/CAD account, (b) Paystack USD for the US only, (c) another provider that supports GBP and CAD (⚠ I have not verified any), (d) charge in USD or NGN for everyone with clear disclosure. | Paystack cannot charge GBP or CAD. | (a) now; (b) for the US once Paystack USD is enabled; (c) investigated if volume justifies it. |
| D3 | Does the business want to enable **international payments and USD** on its Paystack account, and open a Zenith USD account? | Needed for any online international card payment. | Apply now; it takes time and does not block Stage A or B. |
| D4 | **Customs, import duties, VAT/GST and sales tax:** who pays? Is tax collected at checkout? | UK, Canada and US each have different rules; this is a legal and tax question, not a coding one. | Ask an accountant. Until decided, state "duties and taxes are not included" in the quote email. |
| D5 | **Returns and refunds from abroad:** who pays return shipping? | Needs to appear in the Shipping & Returns page. | Decide before launch; I will update the legal pages. |
| D6 | **Address rule:** must the delivery country match the selected market? | Prevents buying at one market's price and shipping elsewhere. | Yes, with a clear "switch market" message. |
| D7 | **Quote validity** (for example 7 days) and what happens to stock held for a quote. | Avoids stale quotes and reserved stock. | 7 days; stock only deducted when paid, as now. |
| D8 | **Price flash:** accept a placeholder until the market is known (simple), or generate a static page per market (no flash, more work, 4 versions of each page). | Visitors outside Nigeria otherwise briefly see the default market. | Start with the placeholder; move to per-market pages if it bothers you. |
| D9 | **Exchange-rate helper:** is it wanted, and is a free rates source acceptable? | Optional convenience for the admin. | Defer; add after Stage B. |
| D10 | **Per-market prices:** who supplies the USD, CAD and GBP prices for all 10 current products? | Products without a price in a market are shown as "not available in your region". | The client provides a price list; admin enters or bulk-uploads them. |
| D11 | Should **Ghana** (already in the address list) be dropped or become a market later? | Keeps the address list consistent with the markets. | Keep addresses as they are; markets are only the four named. |

---

## 10. Risks

- **Breadth of the refactor.** About 117 formatting calls and roughly 75 price reads change. Mitigation: wrappers keep Nigerian output identical, covered by tests, plus a build and a comparison of key pages before and after.
- **Hydration and flash of the wrong currency** on static pages (D8).
- **Mixing currencies in totals.** Admin analytics, customer order history and emails must all be currency-aware, or they will show wrong sums. Treated as a requirement, not polish.
- **Quote orders reserve nothing.** Stock is only deducted on payment, so a quoted item can sell out before the customer pays. The quote email says "subject to availability".
- **Tax and legal exposure** for selling into three new jurisdictions (D4, D5). Not solved by code.
- **Third-party limits.** Paystack's GBP/CAD gap is the main one (section 7).
- **Concurrent edits.** Other work is happening in this repository at the same time (checkout notes, form fields). The multi-market work touches checkout and pricing, so it should start from a clean, committed state.
- **Dollar sign ambiguity.** USD and CAD both use `$`; hence `CA$` and the code beside totals.

---

## 11. Sources

- [Paystack: Supported currencies](https://paystack.com/docs/v2/api/supported-currencies)
- [Paystack: Enabling international payments for your business](https://support.paystack.com/en/articles/2130690)
- [Paystack blog: Public beta of USD settlement](https://paystack.com/blog/product/new-accept-payments-in-usd)
- [Paystack blog: USD payouts into Zenith Bank accounts](https://paystack.com/blog/product/zenith-bank-usd-settlements)
