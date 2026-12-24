# UI/UX and mobile audit (2026-12-24)

Method: read the storefront, checkout, account and admin code; screenshots at 375px in Chrome; automated overflow checks at
8 widths (`docs/testing.md`). About 90% of customers are on phones, so phone behaviour decided the priorities.
Status: **Done** = implemented and checked, **Open** = not changed, **Needs approval** = a larger redesign, deliberately not started.

## High

| # | Finding | Status |
| --- | --- | --- |
| H1 | Collection pages cut titles and descriptions to two lines (`line-clamp-2`), and "You might like" names were clipped. | Done. Full eyebrow, title and description now show on collection pages and the collections index. |
| H2 | Three separate copies of input styling; selects were thinner than inputs; 14px text made iPhones zoom the page on focus. | Done. One shared control style (`controlClass`, 16px text, 44px minimum height) is used by auth, checkout, account, contact, reviews, search and admin. Checkboxes and radios share `checkClass`. |
| H3 | Shop and collection toolbars scrolled sideways at 320px (found by the new responsive tests). | Done. Product count becomes screen-reader-only below 360px. |
| H4 | Checkout had no pickup path: every order demanded an address. | Done. Delivery or Store pickup, no address, free, with a clear "wait for the ready email" message. |
| H5 | The Lookbook was hardcoded and could not be edited. | Done. Admin > Looks. |

## Medium

| # | Finding | Status |
| --- | --- | --- |
| M1 | Homepage sections all used the same heading treatment, so Rail, New Arrivals, Gallery and Journal blended together. | Done. Numbered markers and accent rules, a blue-wash gallery band, and a solid brand Studio Journal band. |
| M2 | Page padding was large on phones (long scroll before content). | Done for shop, item, about, wishlist, cart, collections. Checkout, account and auth spacing were left as they are because they already used compact, step-based layouts. |
| M3 | Product cards and quick view use `h3` directly under the page `h1` on shop, archive and collection pages (skips a level). | Open. Add a visually hidden `h2` ("Products"). Low risk. |
| M4 | Hero slides and review thumbnails have empty `alt` text (`hero.tsx`, `reviews-page.tsx` lines ~83 and ~165). | Open. Needs real descriptions from the owner or the product name as alt. |
| M5 | The checkout `h1` only renders after the bag loads on the client, so crawlers and screen readers briefly see none. | Open. Low risk to render the heading on the server. |
| M6 | Sticky offsets hardcode `top-[72px]` for the header; if the announcement bar or header height changes, bars overlap. | Open. Move the header height to a CSS variable. |
| M7 | The reviews page is "preview only": submitted reviews are not saved. | Open, functional. Needs a decision on moderation before wiring it to the database. |
| M8 | Cookie banner and the newsletter pop-up can cover the first screen of content on a phone. | Open. Consider delaying the pop-up until after the first interaction on phones. |

## Low

| # | Finding | Status |
| --- | --- | --- |
| L1 | X and TikTok footer links are placeholders (TODO in `storefront.tsx`). | Open, needs the real URLs. |
| L2 | Many JSX lines are very long, which makes review and merging harder. | Open. Run `pnpm format` as its own commit so the diff stays reviewable. |
| L3 | `scripts/seed-firestore.ts` overwrote the settings document on every run. | Done: settings are now written only with `--force`. |
| L4 | The mock payment page leaves the address bar on the callback URL (mock only). | Open, harmless in production. |

## Already good (kept as is)

Sticky add-to-bag bar on the product page, free-delivery progress bars in the bag and checkout, an order timeline, per-piece sizing in
"shop the look", and a "Complete the look" block on products. The brief's suggestions for a cart progress indicator and an order
tracking timeline are therefore already present; the timeline now has a pickup variant (Order placed > Payment confirmed > Preparing > Ready for pickup > Collected).

## Larger redesigns (approved 2026-12-24)

| # | Redesign | Status |
| --- | --- | --- |
| R1 | **Filters as a bottom sheet with live counts.** It was already a bottom sheet with a live "View N pieces" button. Added: a count on every collection, size and colour option (how many pieces it would give), options that would give zero are disabled, and the button says "No pieces match" instead of "View 0". | Done |
| R2 | **Mini-bag sheet** after "Add to Bag" on a product page or quick view: what was added, bag subtotal, free-shipping progress, Checkout / View bag / Keep shopping. Quick-add on product cards and the Lookbook still use the quiet toast so multi-adding is not interrupted. | Done |
| R3 | **Shorter header on phones**: 60px instead of 72px (72px from the sm breakpoint up). One CSS variable (`--header-h`) now drives the header and every sticky bar under it (shop toolbar, checkout steps, account tabs), which also closes audit item M6. The announcement bar already scrolls away because only the header is sticky. | Done |
| R4 | **Editorial product page.** Full product page only (the quick-view drawer is unchanged): a swipeable photo strip on phones, every photo stacked in a two-column grid from `lg` (each opens the full-screen viewer), a sticky info column, and Fit & fabric / Delivery & returns / Sizing accordions. | Done (`product-detail.tsx`; `e2e/flows/product-page-and-contact.spec.ts`) |
| R5 | **Split `storefront.tsx`.** Moved out: shared pieces (`storefront-parts.tsx`), product page and "Complete the look" (`product-detail.tsx`), footer (`store-footer.tsx`), journal banner (`journal-banner.tsx`). The file went from 624 to about 425 lines. The `Storefront` component itself (state, bag, filters sheet) is still one function; splitting it further needs the shared state moved into a context first. | Partly done |
