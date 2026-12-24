# Markets (country pricing)

The store sells in four markets, each priced in its own currency:

| Market | Currency | Status |
| --- | --- | --- |
| Nigeria (NG) | NGN | Always on. Delivery by zone, paid online with Paystack. Unchanged. |
| United States (US) | USD | Off until switched on in Admin > Markets. |
| Canada (CA) | CAD | Same. |
| United Kingdom (GB) | GBP | Same. |

**Only Nigeria is on by default**, so a store that has not set up other countries looks exactly as before.

## What works today (Stage A)

- **Prices.** A product keeps its Nigerian price in `price` / `previousPrice` (whole naira). Prices for other
  markets live in `Product.markets` (`{ US: { price, previousPrice?, available? }, ... }`). They are typed by an admin and
  **never converted**: a product with no price in a market is simply not sold there and does not appear.
- **Selector.** Shown (header on desktop, menu drawer on phones, footer everywhere) only when two or more markets are on.
  Order of precedence: the shopper's own choice (cookie `bl_market`) > the market saved on their account (signed in, no choice
  on this browser) > an IP suggestion (cookie `bl_geo`, set by `src/proxy.ts` from Vercel's `x-vercel-ip-country`) > the
  store's default market. A market only counts when it is enabled.
- **Bag.** Switching market keeps the bag. Pieces not sold in the new market are set aside (with a note) and return if the
  shopper switches back.
- **Checkout.** Online checkout is Nigeria-only. In any other market `/checkout` says orders there "open soon" and offers the
  support email or switching to Nigeria. The server is unaffected: it prices every order in naira from the database.
- **Admin.** Admin > Markets: switch countries on and set prices in a grid. Product form: "Prices in other countries".
  Products list: shows prices abroad and a "Missing a price abroad" filter.

## Code map

- `src/lib/pricing/` pure module (no server imports): `markets.ts` (codes, config, `normalizeMarkets`),
  `money.ts` (`formatMoney`), `price.ts` (`priceFor`, `inMarket`, `cartTotals`), `parse.ts` (admin input validation).
- `src/components/market-context.tsx` (`useMarket()`), `market-picker.tsx` (flags, button, sheet).
- `src/proxy.ts`, `src/app/api/market/route.ts` (saves a signed-in customer's market).
- Settings: `StoreSettings.markets` (raw, read through `normalizeMarkets`). Account: `User.market`.
- Tests: `tests/pricing.test.ts` (`pnpm test:unit`), `e2e/flows/markets.spec.ts`.

## Not built yet (needs the owner's decisions, see `multi-market-proposal.md`)

International orders (quote workflow, order currency snapshot, statuses `quoting` / `quoted`, emails), international
payment (Paystack supports NGN and USD for a Nigerian business, not GBP or CAD), courier rates, per-currency analytics.
Fixed-amount discount codes, referral credit and the free-shipping threshold stay naira-only.
