# Store pickup and Looks: data model and operations

## Store pickup

- `Order.fulfilment?: 'delivery' | 'pickup'`. Absent means delivery, so every existing order keeps working unchanged.
- A pickup order stores a placeholder address (`line1: 'Store pickup'`, `line2` = the pickup address from settings at order time, country Nigeria) so older screens that read an address do not break. Screens check `fulfilment` first.
- New order status **`ready`** ("Ready for pickup"; the final `delivered` status reads "Collected" for pickup orders). Allowed path for pickup: paid > processing > ready > delivered; `shipped` is not allowed for pickup and `ready` is not allowed for delivery. Cancel and refund still work from any paid status.
- Pricing: pickup shipping is always 0 and is refused when `pickupEnabled` is false. The server recomputes everything; the client never sends a price.
- Payment is unchanged: the order is created pending and paid through Paystack (webhook and callback both idempotent). A pickup order is **not** ready until staff mark it so.
- Email: new `order-ready` template, sent when the admin marks the order ready. Confirmation, paid and admin-new-order emails mention pickup and the "wait for the ready email" instruction.
- Settings (Admin > Settings > Store pickup): `pickupEnabled` (default true), `pickupAddress`, `pickupHours`. **Owner action:** fill in the address and hours; until then customers are told the address will come by email.

## Looks (Lookbook)

- New Firestore collection **`looks`**, one document per look, id = slug:
  `{ slug, title, note?, image: {url, alt} | null, products: string[] (product slugs, ordered), published, position }`.
- Looks reference products by slug only. Name, photo, price, sizes and stock always come from the catalogue.
- Storefront: `/lookbook` shows published looks that still have at least two available products, in `position` order. Archived or deleted products are skipped silently; the admin list flags such looks.
- Admin: **Looks** section (create, edit, delete, reorder, publish toggle, product picker with ordering, live preview). All actions re-check the admin role on the server and validate that every slug exists.

## Rolling out to the live Firestore (needs the owner's go-ahead)

All changes are additive: no existing field is renamed, retyped or removed.

1. Deploy the code.
2. `pnpm dlx tsx --env-file=.env.local scripts/seed-firestore.ts` adds the three starter looks if `looks` is empty (it adds only what is missing without `--force`).
   The script now leaves the `settings` document alone unless you pass `--force` (changed 2026-12-24), so saved shipping and pickup values are safe. Never use `--force` on live data without a backup.
3. Admin > Settings > Store pickup: enter the address and hours.
4. Settings documents saved before this change have no pickup fields; the app treats a missing `pickupEnabled` as on, with an empty address and hours.
