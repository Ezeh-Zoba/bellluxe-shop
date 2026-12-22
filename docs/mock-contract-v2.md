# Contract additions, round 2 (read docs/mock-contract.md first; same rules apply)

Allowed this round: `pnpm add firebase` (client SDK) only for the Storefront agent's Google sign-in. No other packages.

## New contract (already in types.ts / contracts.ts / services/index.ts)
- Types: `StockAlert`, `ContactMessage`, `Order.creditUsed`, `Order.creditSettled`, EmailKinds `back-in-stock` and `contact-message`.
- Db: `deleteNewsletter`, `listStockAlerts`, `saveStockAlert`, `listMessages`, `saveMessage`.
- `Storage` service: `getStorage().put({name, contentType, data}) -> {url}`, env `STORAGE_MODE` (mock|live), adapters at `src/lib/services/storage/{mock,firebase}.ts`.

## Domain API additions (owned by the Domain agent, src/lib/domain/)
```ts
quote(input + { useCredit?: boolean })        // result gains creditUsed: number (min(user.rewardCredit, subtotal+shipping-discount), only when userId present; total reduced)
placeOrder(input + { useCredit?: boolean })
subscribe(...)  // result NO LONGER contains `code`: the code is emailed only. Shape: { ok:true; already?:boolean } | { ok:false; error }
sweepAbandonedOrders(maxAgeMinutes = 45): Promise<number>  // cancels never-paid `pending` orders older than N min (history note 'Abandoned'), restores creditUsed; idempotent
subscribeStockAlert(i: { email: string; slug: string; color?: string; size?: string }): Promise<{ ok: true } | { ok: false; error: string }>
notifyRestock(slug: string): Promise<number>   // emails + marks notified every un-notified alert for slug when product now has stock > 0; returns count. Call after any stock increase.
submitContact(i: { name: string; email: string; subject?: string; message: string; website?: string }): Promise<{ ok: true } | { ok: false; error: string; fieldErrors?: Record<string,string> }>
trackOrder(i: { orderId: string; email: string }): Promise<{ ok: true; order: Order } | { ok: false; error: string }>  // generic error text for any mismatch; email compared case-insensitively
```
Routes (Domain agent): `POST /api/stock-alerts`, `POST /api/contact`, `POST /api/track-order` (all rate-limited, JSON in/out, honeypot where relevant).
## Shipping zones (round 3)
- `StoreSettings.shippingFlat` is replaced by `shippingLagos` (default 4000), `shippingNigeria` (default 6000) and `internationalNote`. Old persisted data is migrated (`shippingFlat` becomes `shippingNigeria`, Lagos gets 4000) by `normalizeSettings()` in `db/seed.ts`, used by the mock adapter's `migrate()` and the Firestore adapter's `getSettings()`.
- Pure helper `src/lib/shipping.ts` (client + server safe): `NIGERIAN_STATES`, `shippingZone({country,state}) -> 'lagos'|'nigeria'|'international'`, `shippingFor(zone, subtotal, settings) -> number|null`, `canonicalState()`, `isNigeria()`.
- `quote(input + { address?: { country?: string; state?: string } })`: no address = rest-of-Nigeria rate. The free-shipping threshold (`freeShippingThreshold`, <= 0 means none) applies to the Nigerian zones only and is tested against the pre-discount subtotal, as before.
- International (non-Nigeria country) is NOT sold at checkout: `quote` returns `{ ok:false, error, field:'address.country' }` and `placeOrder` returns `fieldErrors['address.country']`. International deliveries are quoted by email to `settings.supportEmail`.

`charge.failed` now sets the order to `cancelled` (note 'Payment failed') and restores creditUsed; a later `charge.success` for that same reference is still accepted only if the order is not cancelled-by-failure... keep existing "payment for cancelled order is noted" behaviour.
