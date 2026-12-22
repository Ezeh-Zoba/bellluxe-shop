# Belluxe Studios

Premium fashion storefront for **Bellsluxury by Olamibells**.
*Knowledge Is Power. Est. 2020.*

A Next.js storefront with an interactive clothing rail, quick view, a shopping bag, a checkout flow, customer account screens, and an admin dashboard preview.

> **Status: front-end preview.** The UI is built and running on a local seed catalog. There is no backend yet: no auth, payments, database, or image storage. Forms and checkout are clearly labelled as previews and do not charge or save anything.

## Features

- **Digital wardrobe:** a horizontal clothing rail where the hovered garment lifts and the others recede. Tap to select on touch devices.
- **Shop and Archive:** filters (category, collection, colour, size, price, sale), sorting, active filter chips, and sold-out pieces kept in a separate archive.
- **Quick view and product pages:** colourway switching, zoom, size and quantity selection, "You may also like", and "Recently viewed".
- **Bag:** a slide-over drawer, drag-to-bag, and a free-shipping progress bar.
- **Checkout flow (preview):** contact, shipping, delivery, payment, and review, plus an order confirmation page.
- **Accounts (preview):** sign in, sign up, forgot password, orders, and guest order tracking.
- **Wishlist, dark mode, and mobile-first layouts.**
- **Admin preview** at `/admin`: overview, products, orders, inventory, customers, collections, analytics, and settings, all with sample data.

## Tech stack

- Next.js 16 (App Router) and React 19
- TypeScript
- Tailwind CSS 4
- pnpm

## Getting started

Requires Node.js 20+ and pnpm.

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000. To use another port: `pnpm dev -- --port 3100`.

```bash
pnpm build   # production build
pnpm start   # serve the production build
```

## Project structure

```
src/
  app/
    (frontend)/        Storefront routes and UI
      storefront.tsx   Main storefront component
      extra-pages.tsx  Checkout, account, orders, contact, FAQ, newsletter
    (admin)/admin/     Admin dashboard preview
  lib/
    seed-data.ts       Local product and collection catalog
    store-data.ts      Data access layer (swap for a database later)
legacy-payload/        Parked CMS code from the original design export (unused)
```

## Catalog data

Products live in `src/lib/seed-data.ts`, sourced from the existing Bellsluxury store. Details that were not published (sizes, SKUs, stock counts, extended descriptions) are intentionally left blank rather than invented. To add or edit a product, change that file.

`src/lib/store-data.ts` exposes three functions (`getStore`, `getProduct`, `getEdit`). When a backend is added, replace those with database queries and the components will not need to change.

## Routes

| Route | Description |
| --- | --- |
| `/` | Homepage and clothing rail |
| `/shop`, `/shop/[slug]` | Catalog and product pages |
| `/archive` | Sold-out pieces |
| `/collections`, `/collections/[slug]` | Collections |
| `/lookbook`, `/about` | Editorial pages |
| `/cart`, `/checkout`, `/order-confirmation` | Bag and checkout |
| `/account`, `/account/orders`, `/wishlist` | Customer area |
| `/contact`, `/faq`, `/size-guide`, `/shipping-returns` | Client services |
| `/admin/*` | Admin dashboard preview |

## Roadmap

- [ ] Authentication (customers and admin roles)
- [ ] Database for products, orders, customers, and reviews
- [ ] Image storage and uploads
- [ ] Payments and server-side verification
- [ ] Real order tracking and transactional emails
- [ ] Protect `/admin` with login and role-based access
- [ ] Full-screen image viewer and "Complete the Look"
- [ ] Final copy for About, Lookbook, Size Guide, and Shipping & Returns

## Deployment

Import the repo into Vercel. No environment variables are required for the current preview.

> `/admin` has no login yet and shows sample data only. Do not use it with real data until authentication is added.

## License

All rights reserved. © Bellsluxury by Olamibells.

## Going live
The app runs on mock services by default (database, auth, payments, mail). See [docs/going-live.md](docs/going-live.md) to connect Firebase, Paystack and Mailtrap, and [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) for the full plan.
Mock logins: admin@belluxe.test / admin1234, customer@belluxe.test / customer1234.

