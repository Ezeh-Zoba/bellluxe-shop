# Testing roadmap and how to run the tests

Last updated 2026-12-24. Everything below that says **executed** was run on that date against the dev server in **mock mode**
(`DATA_MODE`, `AUTH_MODE`, `PAYMENTS_MODE`, `MAIL_MODE`, `STORAGE_MODE` all `mock`). Nothing here talks to Firebase, Paystack or
Mailtrap, so a green run says nothing yet about those live services (see "Not yet covered").

## Running

```
pnpm exec playwright --version         # @playwright/test is a devDependency; tests use the installed Google Chrome (channel: 'chrome')
pnpm test:flows                        # customer, auth and admin flows (phone and desktop)
pnpm test:responsive                   # layout at 320, 375, 430, 480, 768, 1024, 1280, 1536 px
pnpm test:visual                       # visual regression, kept separate on purpose
pnpm test:e2e                          # flows + responsive (not visual)
E2E_BASE_URL=http://localhost:3100 pnpm test:e2e   # reuse a server you already started
```

Port 3000 may belong to another project on your machine, so the config defaults to **3100** (`E2E_PORT` changes it) and starts
`next dev` itself when no server is running. The tests place orders and create or delete looks: never point `E2E_BASE_URL` at a live site.
Workers are 1 because the specs share one in-memory mock database. Reports: `playwright-report/`, failures: `test-results/` (both git-ignored).

## What exists

| Category | Files | What it proves | Status |
| --- | --- | --- | --- |
| Customer checkout | `e2e/flows/pickup-checkout.spec.ts` | Store pickup needs no address, shipping shows "Free (store pickup)", payment through the mock Paystack page completes and the confirmation explains the wait for the "ready" email. Home delivery still validates the address. | executed, passing (phone + desktop) |
| Admin lookbook | `e2e/flows/admin-looks.spec.ts` | Admin builds a look from existing products, it appears on `/lookbook` with product links, deleting removes it; a look with one product is refused. | executed, passing |
| Admin orders | `e2e/flows/admin-pickup-orders.spec.ts` | A pickup order shows a Pickup badge, moves paid > processing > ready in the admin, the customer sees "ready for collection" on order tracking, and the ready email is in the mock outbox. | executed, passing |
| Auth | `e2e/flows/auth.spec.ts` | Wrong password message, sign-up validation, new account lands in `/account`, `/admin` closed to visitors. | executed, passing |
| Races (unit) | `tests/discount-and-payment-races.test.ts` (`pnpm test:unit`) | Two checkouts cannot share one single-use code; a returning customer can reuse theirs; cancelling frees it; paying spends it; two concurrent pending-to-paid claims give one winner and stock is deducted once. Checked to fail without the fix. | executed 2026-12-24, 7/7 passing against the **mock** database. The Firestore transactions use the same rules but have not run against a real project. |
| Email footer (unit) | `tests/email-footer.test.ts` (`pnpm test:unit`) | Instagram and TikTok icon links with alt text, the Instagram link from settings (and a safe fallback for a bad one), the contact email, plain-text profile links. The icon PNGs (`public/brand/email-*.png`) load from the public domain, so they only show in a real inbox once deployed. | executed, 5/5 passing |
| Account on a small phone | `e2e/flows/account-phone-layout.spec.ts` | At 340px: no sideways scroll on the account overview and rewards, codes and ids sit on one line beside a 44px copy icon, card titles and the email do not break mid-word. | executed, passing (phone only) |
| Product page and contact | `e2e/flows/product-page-and-contact.spec.ts` | Every photo is a tile that opens the full-screen viewer, the Delivery & returns and Sizing accordions open, and the footer and contact page show the TikTok link and the contact email. | executed, passing (phone + desktop) |
| Storefront redesign | `e2e/flows/storefront-redesign.spec.ts` | Mini-bag sheet after Add to Bag (and Keep shopping / View bag), filter option counts match the result button, phone header is at most 62px and `--header-h` is 60px. | executed, passing (phone + desktop; the header check is phone only) |
| Responsive | `e2e/responsive.spec.ts` | 15 routes have no sideways scroll at 8 widths; form controls are 16px. | executed, passing at all 8 widths |
| Visual regression | `e2e/visual.spec.ts` | 6 pages x 3 widths compared to stored screenshots. | baselines **created** 2026-12-24 and re-run once (18/18 identical). They come from the dev server on Windows, so regenerate them on the machine/CI that will enforce them. |

Executed total on 2026-12-24: **146 functional/responsive tests passed, 0 failed**, plus 18 visual comparisons passed.
Two real defects were found by these tests and fixed: shop and collection toolbars scrolled sideways at 320px, and the
mock payment page leaves the address bar on the callback URL (mock only; the test asserts on page content instead).

## Not yet covered (planned, in priority order)

1. **Live-service smoke tests** (blocked on credentials and the owner's go-ahead). Follow `docs/going-live.md`: Firestore reads/writes,
   Firebase Auth sign-in, Mailtrap delivery. These need the live env vars set, so they are manual until then.
2. **Paystack**: real test-mode payment, webhook signature check, the webhook and the callback both arriving for one order (idempotency).
   Today only the mock gateway is exercised. Do not treat payments as verified.
3. **Firebase Storage**: admin image upload to a look, product or collection, and the resulting URL rendering on the storefront. Today only the local mock upload is exercised.
4. Admin: product create/edit/archive, collection edit, discounts, settings save (pickup address and hours), stock adjustments. Not automated yet.
5. Account area: addresses, profile, rewards, reorder. Not automated.
6. Cross-browser: WebKit (iOS Safari is the browser most customers use) and Firefox. Only Chrome has been run.
7. Accessibility: automated axe scan per page plus keyboard-only walkthrough of checkout.
8. Performance: Lighthouse (mobile, throttled) on `/`, `/shop`, a product page, `/checkout`, run against `pnpm build && pnpm start`, not the dev server. Not run yet, so no scores are claimed.
9. Visual regression on checkout steps and the admin once their layouts settle.

## Known test caveats

- Dev-only widgets (the "MOCK MODE" badge, Next's dev indicator, cookie banner) are inside the visual baselines. Mask them or run visual tests against a production build before enforcing them in CI.
- Tests rely on seeded mock data (product and collection slugs such as `headwear`). Resetting the mock database at `/dev/reset` keeps them valid; changing seed slugs needs the specs updated.
- Page loads on a cold dev server compile on first request, so first runs are slower and the specs use generous timeouts for that.
