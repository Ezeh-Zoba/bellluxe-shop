# Belluxe Studios: Implementation Plan (Firebase + Vercel)

Status: planning only. No access to Firebase, Vercel, Paystack or Mailtrap yet.
Chosen stack: **Option B, Firebase and Vercel.**

## 0. Current state of the repo (checked 2026-12-22)
- Storefront and a mock admin preview only. There is no `payload.config.ts` and no `src/collections/`.
- Products and orders come from `src/lib/seed-data.ts` and `src/lib/store-data.ts`. Nothing persists.
- The admin lives in `src/app/(admin)/admin/[[...section]]` and is client-side only.
- `package.json` has Payload and Figma packages. It has no firebase, paystack or mailtrap packages.

## 1. Decisions to make before coding
1. **Where data lives.** Pick one:
   - **Firestore** (simplest with Firebase). The existing custom admin UI becomes the real admin. Payload is dropped.
   - **Postgres (Neon or Supabase) plus Payload** with a DB adapter. This gives you a ready-made admin, but it adds another service.
2. **Payload and Figma Make rules.** `AGENTS.md` forbids adding a `db` adapter or replacing `buildFigmaConfig()`. Option B conflicts with that, so the Payload/Figma parts must be removed or `AGENTS.md` updated. Decide this first.
3. **Admin auth.** Use Firebase Auth with a custom claim `role: "admin"`, checked on the server.
4. **Server code.** Use Next.js route handlers and server actions on Vercel, with `firebase-admin` for privileged access.

## 1b. Mock-first architecture (build now, connect later)
Every external service sits behind an interface in `src/lib/services/`. Pages, server actions and the admin only import the interface. A factory picks the implementation from one env var per service.

```
src/lib/services/
  types.ts            shared domain types (Product, Order, User, Subscriber, Discount...)
  db/        index.ts (factory), mock.ts, firestore.ts   -> DATA_MODE=mock|live
  auth/      index.ts, mock.ts, firebase.ts              -> AUTH_MODE=mock|live
  payments/  index.ts, mock.ts, paystack.ts              -> PAYMENTS_MODE=mock|live
  mail/      index.ts, mock.ts, mailtrap.ts              -> MAIL_MODE=mock|live
```

- **Mock db:** in-memory store seeded from `seed-data.ts`, persisted to a local JSON file in dev. It supports products, orders, users, subscribers, discounts and referrals, with the same stock-deduction transaction logic the real one needs.
- **Mock auth:** a dev sign-in form (Google and email buttons work against fake users), with the same session cookie shape and `role: admin | customer`.
- **Mock payments:** a fake hosted-checkout page with "Pay success" and "Pay fail" buttons. It calls the same webhook handler that Paystack will call, so stock, order status and emails are tested end to end.
- **Mock mail:** writes emails to an in-app **dev outbox** page (`/dev/outbox`) and the console, using the real templates.
- **Business logic stays shared:** pricing, discount rules, stock deduction, status transitions and referral rules live in plain functions that use the interfaces. Only the thin adapters change.
- **Going live per service:** add the credentials, write or finish the adapter file, and flip `*_MODE=live`. No UI changes.
- A `/dev` banner shows which services are mocked, and the build fails in production if any service is still `mock`.

**Mock-phase build order:** types and interfaces → mock db and seed → storefront reads via the interface → mock auth and account pages → mock checkout, webhook and stock → mail templates and outbox → admin (products, orders, dashboard, newsletters) → popup and 5% code → referrals.

## 2. Access and accounts to obtain (the blocker list)
| Service | What to get |
|---|---|
| Firebase | Project, Web app config, Auth providers, Firestore, service-account key |
| Google Cloud | OAuth consent screen, authorized domains |
| Vercel | Account, GitHub repo import, env vars, custom domain |
| Paystack | Business account, verification, test and live keys, webhook URL |
| Mailtrap | Account, sending domain, DNS (SPF, DKIM, DMARC), API token |
| Domain registrar | DNS access |
| GitHub | Repo for Vercel deploys |

## 3. Firebase console setup
1. Create the project and add a Web app. This gives you the public config values.
2. Authentication → enable **Google** and **Email/Password**.
3. Authorized domains: add `localhost`, the Vercel preview domain and the production domain.
4. Google OAuth consent screen: app name, support email, logo.
5. Firestore database in production mode, with security rules (customers read only their own docs; all writes go through the server).
6. Storage bucket for product images, if not using another host.
7. Project settings → Service accounts → generate a private key for the server.

**Env vars**
```
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_APP_ID
FIREBASE_PROJECT_ID          (server only)
FIREBASE_CLIENT_EMAIL        (server only)
FIREBASE_PRIVATE_KEY         (server only)
```

## 4. Sign-in (Google and email)
- Login, signup, forgot-password and email-verification pages.
- Client signs in with the Firebase SDK. The server verifies the ID token and sets a session cookie (`createSessionCookie`).
- A `users` document is created on first sign-in with: `email`, `name`, `referralCode`, `referredBy`, `firstOrderDiscountAvailable`, `addresses`.
- Protect `/account/*`, `/checkout` and `/admin/*` with a server-side check.

## 5. Mailtrap emails
- Verify the sending domain, then use the Sandbox inbox in dev and Email Sending in prod.
- Env: `MAILTRAP_API_TOKEN`, `MAIL_FROM`.
- Server-only `lib/mail.ts` using the `mailtrap` package.
- Templates: welcome and verify, **order confirmed**, **order shipped** (tracking), **order delivered**, password reset, newsletter welcome with discount code, low-stock alert (to admin).
- Send order emails whenever an order's `status` changes, from one shared function (no scattered calls).

## 6. Paystack payments
- Env: `PAYSTACK_SECRET_KEY` (server), `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`.
- Checkout: the server builds the order and recomputes prices from the database, never from the client. It then calls `transaction/initialize` and redirects.
- Callback page verifies the transaction.
- Webhook `/api/paystack/webhook`:
  - verify the `x-paystack-signature` HMAC (SHA512 with the secret key)
  - handle `charge.success` idempotently
  - mark the order paid, deduct stock, send the confirmation email
- Register the webhook URL in the Paystack dashboard. Test keys first, then live.
- Handle failed or abandoned payments and refunds.

## 7. Admin UI
- **Products:** create and edit with images, price, variants, `stock`, `lowStockThreshold`, category and status (draft or published). Published items show on the storefront.
- **Stock:** deduct in a Firestore transaction when payment is confirmed. Reserve at checkout and release on timeout. Restore on cancel or refund. Show low and out-of-stock states.
- **Orders:** list, filter and search. Status flow: `pending → paid → processing → shipped → delivered`, plus `cancelled` and `refunded`. Include a tracking number field. A status change triggers the matching email.
- **Dashboard:** revenue, orders (today, week, month), average order value, top products, low stock, new subscribers, sales chart.
- **Newsletters:** compose, preview, send to subscribers, with an unsubscribe link.
- **Discounts and referrals:** view and manage codes.

## 8. Newsletter and first-visit popup
- `subscribers` collection: `email`, `source`, `discountCode`, `redeemed`.
- Popup Client Component: shows once after a delay or on exit intent, with a stored dismissed flag.
- On subscribe, the server validates the email, creates a **single-use 5% code** tied to that email and emails it.
- Checkout validates the code, allows it on the first order only, and marks it redeemed.
- Add a honeypot or rate limit against spam signups.

## 9. Customer account page
- `/account` for profile and addresses.
- `/account/orders` and `/account/orders/[id]` with a status timeline and tracking.
- Rewards panel: first-order 5% banner, unused codes, and the referral link with a count of successful referrals and credits.
- Referral rules: reward both parties after the friend's first paid order. Block self-referral and duplicates.

## 10. Deploying on Vercel
1. Push the repo to GitHub and import it into Vercel.
2. Add every env var to Production and Preview. Never use `NEXT_PUBLIC_` for secrets.
3. For `FIREBASE_PRIVATE_KEY`, keep the `\n` newlines intact.
4. Add the custom domain. Add it to Firebase Authorized domains and the Mailtrap sending domain.
5. Set the Paystack live keys and webhook URL. Move Mailtrap from Sandbox to Email Sending.
6. Smoke test: sign up, subscribe, pay with a test card, confirm the emails arrive, check the stock deduction, and move the order through shipped and delivered.

## 11. What else would make it great
**Must have**
- Server-side price and stock validation, and idempotent webhooks.
- Legal pages (privacy, terms, returns, shipping) and cookie consent.
- Shipping zones, rates and a free-shipping threshold.
- Guest checkout or account creation after purchase.
- Error monitoring (Sentry), backups, and an admin audit log.

**Recommended**
- SEO: metadata, sitemap, robots, product structured data, Open Graph images.
- Search, filters, sort and variants (size and colour).
- Wishlist and abandoned-cart emails.
- Reviews with moderation.
- Analytics (GA4 or Plausible).
- Accessibility pass (focus states, modal focus-trap, contrast) and mobile checkout testing.
- PDF receipts, and a returns and refunds flow.

**Later**
- Gift cards, bundles, loyalty tiers, multi-currency (NGN and USD), WhatsApp notifications, CSV import and export, customer segments.

## 12. Suggested build order
1. Decide the data layer (section 1) and get Firebase and Vercel access.
2. Data model and seed, then rewire the storefront to read from it.
3. Firebase auth and the account page.
4. Paystack checkout, webhook and stock deduction.
5. Mailtrap order emails.
6. Real admin UI: products, orders, dashboard.
7. Newsletter, popup and 5% code, then referrals.
8. Legal, SEO and monitoring, then deploy.
