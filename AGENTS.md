# Belluxe Studios (bellsluxe)

Premium fashion storefront and admin for **Bellsluxury by Olamibells**.
Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4, deployed on **Vercel**,
with **Firebase** (Firestore, Auth, Storage) as the backend, **Paystack** for payments and
**Mailtrap** for email.

This file is supplied as project instructions at the start of each task. Do not reread it before
opening source.

This project does **not** use Figma Make or Payload CMS. Do not run `figma make ...` commands, load
`payload-*` skills, or follow a Payload workflow. See "Legacy leftovers" below.

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

## Commands

Use **pnpm** (Node and pnpm versions are pinned in `.mise.toml`).

- `pnpm install` - install dependencies
- `pnpm dev` - dev server on http://localhost:3000 (`pnpm dev -- --port 3100` for another port)
- `pnpm build` - production build. Its `prebuild` step (`scripts/check-services.mjs`) fails a Vercel
  **Production** build unless every service is live (see "Production guard")
- `pnpm start` - serve the production build
- `pnpm format` - oxfmt
- `node --env-file=.env.local scripts/make-admin.mjs <email>` - make an existing Firebase user an
  admin (sets the `role: 'admin'` custom claim; the user must sign out and back in)
- `pnpm dlx tsx --env-file=.env.local scripts/seed-firestore.ts` - copy the sample catalog,
  collections and default settings into the real Firestore (adds only what is missing; `--force`
  overwrites products, collections and settings)

There is no test runner. Verify with `pnpm build` (type-checks) and by loading the affected routes.

## Architecture: services behind interfaces

Every external dependency sits behind an interface in `src/lib/services/contracts.ts` with a mock
and a live adapter. `src/lib/services/index.ts` picks the adapter from one env var per service and
loads it lazily, so live SDKs are never imported in mock mode. **Pages, server actions and the admin
import only the interface (`getDb()`, `getAuth()`, `getPayments()`, `getMail()`, `getStorage()`),
never an adapter or an SDK directly.**

| Service | Switch | Mock (default) | Live adapter |
| --- | --- | --- | --- |
| Database | `DATA_MODE` | in-memory store, persisted to `.data/mock-db.json` in dev | `db/firestore.ts` (Firestore via `firebase-admin`) |
| Sign-in | `AUTH_MODE` | fake accounts and a signed `bl_session` cookie | `auth/firebase.ts` (Firebase Auth) |
| Payments | `PAYMENTS_MODE` | fake checkout at `/dev/pay` | `payments/paystack.ts` |
| Email | `MAIL_MODE` | dev outbox at `/dev/outbox` | `mail/mailtrap.ts` |
| Image uploads | `STORAGE_MODE` | files in `.data/uploads`, served at `/api/uploads/<name>` | `storage/firebase.ts` (Firebase Storage) |

Rules when changing services:

- A new capability means: add it to `contracts.ts`, implement it in **both** the mock and the live
  adapter, then use it. Mock-mode behavior must match what the live adapter would do, including
  errors (for example `adjustStock` throws `INSUFFICIENT_STOCK` below zero).
- Business logic lives in `src/lib/domain/` (checkout, pricing, discounts, orders, stock alerts,
  newsletter, rewards, tracking, validation). Route handlers and server actions stay thin and call
  the domain layer. Shared types are in `src/lib/types.ts`.
- Emails: templates and sending are in `src/lib/emails/`.
- Admin-only server work must check the admin role on the server, not only in the UI.
- Validate and allowlist every submitted field on the server and return structured errors the UI
  can show. Never trust client-supplied prices, totals, or order status.

Reference docs: `docs/going-live.md` (flipping mock to live, smoke test), `docs/mock-contract.md`
and `docs/mock-contract-v2.md` (service and domain contracts), `IMPLEMENTATION-PLAN.md`.

## Project structure

- `src/app/(frontend)/` - storefront pages, account area, checkout, `/dev/*` mock tools
- `src/app/(admin)/admin/[[...section]]/` - the custom admin (products, orders, inventory,
  customers, collections, analytics, newsletter, settings)
- `src/app/api/` - route handlers: `checkout`, `payments/{callback,webhook}`, `newsletter`,
  `contact`, `stock-alerts`, `track-order`, `uploads`
- `src/lib/services/` - service interfaces, factory and adapters
- `src/lib/domain/` - business logic
- `src/lib/seed-data.ts`, `src/lib/store-data.ts` - starter catalog and storefront data
- `src/lib/firebase-client.ts` - browser Firebase SDK (public config only)
- `src/components/` - shared client components and helpers
- `src/instrumentation.ts` - startup warnings for mock services in production or missing credentials
- `scripts/` - `check-services.mjs` (production guard), `make-admin.mjs`, `seed-firestore.ts`

Frontend pages live in `src/app/(frontend)/`. Keep files under that route group unless they are
admin or API code.

## Styling

Tailwind CSS v4 via `@import "tailwindcss"` in `src/app/(frontend)/styles.css`. Use Tailwind
utilities in JSX; keep `styles.css` for the import, theme tokens and truly global base styles.
Do not default to inline style objects or CSS-in-JS.

Images: `next.config.ts` allows `https://bellsluxury.com/wp-content/uploads/**` via
`images.remotePatterns`. Admin uploads come from the storage service (relative `/api/uploads/...`
in mock, Firebase Storage URLs live). Add a `remotePatterns` entry before using a new image host.

## Environment variables

All variables are documented in `.env.example`; copy it to `.env.local` for local work. With no
variables set, every service is a mock and the app runs fully offline.

- **Never read, print, log or commit `.env.local` or any secret value.** `.gitignore` excludes
  `.env*` and `.vercel`. `.env.example` is the only env file to edit, and it holds names and
  comments, never values.
- Server-only secrets (`FIREBASE_PRIVATE_KEY`, `FIREBASE_CLIENT_EMAIL`, `PAYSTACK_SECRET_KEY`,
  `MAILTRAP_API_TOKEN`, `SESSION_SECRET`, `NEWSLETTER_SECRET`) must only be read in server code.
  Never give a secret a `NEXT_PUBLIC_` prefix; those values ship to the browser.
- Add every new variable to `.env.example` and to the Vercel project (Production **and** Preview).
- On Vercel, paste `FIREBASE_PRIVATE_KEY` with its `\n` escapes intact.
- Do not ask the user to paste secret values into chat. Tell them the variable name and where to set it.

## Deploying (Vercel)

Vercel project: `bellluxe-shop` on team `Belluxe Studio`, linked through `.vercel/` (gitignored).
GitHub repo: `Ezeh-Zoba/bellluxe-shop`, branch `main`.

- Preview deploy: `vercel deploy --yes`. Production deploy: `vercel deploy --prod`, only when the
  user asks.
- Previews sit behind Vercel Authentication. Check one with `vercel curl <preview-url>`; a plain
  request returns a login page.
- Logs and status: `vercel inspect <url>`, `vercel logs <url>`, `vercel ls`.
- **Commit author matters.** Vercel blocks a deployment unless the latest commit's author is a member
  of the Vercel team. Commit in this repo as `belluxemedia@gmail.com` (set as the repo-local
  `user.email`). If a deploy shows **Blocked**, check `git log -1 --format='%ae'` first. Do not invite
  people to the team or rewrite history to get around it.
- Commit and push only when the user asks.

### Production guard

`scripts/check-services.mjs` runs as `prebuild`. On a Vercel **Production** build it fails unless
`DATA_MODE`, `AUTH_MODE`, `PAYMENTS_MODE`, `MAIL_MODE` and `STORAGE_MODE` are all `live` and
`SESSION_SECRET` and `NEWSLETTER_SECRET` are set. Preview and local builds are never blocked.
`ALLOW_MOCK=1` disables the guard and is only for an intentional public demo. Do not set it to
make a build pass.

**Temporary exception (owner's decision, 2026-12-24):** `PAYMENTS_MODE` and `STORAGE_MODE` are not required
to be `live` for a Production build (see `DEFERRED` in `scripts/check-services.mjs` and `src/instrumentation.ts`).
While payments are still mocked, real checkout does not work in production. Put both services back under the
guard (empty `DEFERRED`) when the owner says they are ready, and do not do it before.

Flip services to live in this order, testing after each: email, then database and sign-in
together, then image uploads, then payments last (live payments need the live database, because
Vercel's in-memory mock store is lost between requests). Details are in `docs/going-live.md`.

## Verifying frontend work

Before calling a task done:

- Run `pnpm build` and fix every type or build error. Locally this does not trigger the
  production guard.
- Load every route you changed in the dev server (a dev server is normally already running on
  `$PORT`, default 3000) and fix runtime errors. Server Components cannot contain event handlers;
  use CSS or a Client Component boundary.
- For changes that matter in production, also deploy a preview and check it with `vercel curl`.
- When a Client Component calls a Server Action inside `useTransition`, keep `revalidatePath` out
  of the action: return a serializable result and call `router.refresh()` on the client after
  success.

## Data rules (Firestore)

- Preserve ID types and shapes defined in `src/lib/types.ts`; do not assume numeric IDs.
- Orders, customers, messages and subscribers are private records. Only server code using
  `firebase-admin` touches them. Never expose them through client-side Firestore access, and keep
  Firestore security rules closed to the public for these collections.
- Stock changes go through `adjustStock` (atomic). Order placement and payment confirmation must be
  idempotent: the Paystack webhook and the callback can both arrive.
- Schema or data changes that delete, rename, retype or constrain existing fields, or bulk-update
  documents, need the user's confirmation first. Describe the affected data and the migration plan,
  then wait.
- Seed with `scripts/seed-firestore.ts` (never `--force` against real data without asking); do not
  hardcode catalog data in pages.

## Legacy leftovers

The repo began as a Figma Make + Payload template. These remnants are **unused by the app** and
are not to be extended:

- `legacy-payload/` - the old Payload config, collections and image loader
- `.figma/` - Figma Make lifecycle scripts
- `@payloadcms/*`, `payload` and `graphql` in `package.json` (and the `figma-make-app` package name)
- `src/app/(frontend)/.figma/make/[asset]/route.ts` and `src/lib/make-custom-code.tsx`

**Not unused:** `src/lib/make-site-settings.ts` reads `.figma/make/site.json`, and the storefront layout uses it for the
site title, description, icons and **robots**. `robots.index: false` there is why the live site currently sends
`noindex`. Change that file (not metadata elsewhere) to allow search indexing at launch.

Do not delete them as a side effect of other work. Check what still references them (grep `src/`)
and get the user's confirmation before removing anything, since the removal also changes
`package.json` and the lockfile.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
