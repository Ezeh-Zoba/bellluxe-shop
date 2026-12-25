# Going live: from mock to real services

The app runs today on five mock services. Each one sits behind an interface in
`src/lib/services/` and is chosen by one environment variable. Going live means: get the
account, add the credentials, flip the variable. No page or admin code changes.

| Service | Switch | Mock (default) | Live adapter | State of the live code |
| --- | --- | --- | --- | --- |
| Database | `DATA_MODE` | in-memory store, saved to `.data/mock-db.json` in dev | `db/firestore.ts` | Written, **not connected**: needs `firebase-admin` |
| Sign-in | `AUTH_MODE` | fake accounts, `bl_session` cookie | `auth/firebase.ts` | Written, **not connected**: needs `firebase-admin` and the browser SDK |
| Payments | `PAYMENTS_MODE` | fake hosted checkout at `/dev/pay` | `payments/paystack.ts` | **Complete** (plain `fetch`) |
| Email | `MAIL_MODE` | dev outbox at `/dev/outbox` | `mail/mailtrap.ts` | **Complete** (plain `fetch`) |
| Image uploads | `STORAGE_MODE` | files in `.data/uploads`, served at `/api/uploads/<name>` | `storage/firebase.ts` | Written, **not connected**: needs `firebase-admin` |

Every variable is listed in `.env.example`. Nothing is required to run the app in mock mode.

## Order to flip things

1. **Email** first. It is independent, and Mailtrap's sandbox inbox lets you test safely.
2. **Database and sign-in together** (Firebase). Users live in the database, so these two go as a pair.
3. **Image uploads** (Firebase Storage) right after, in the same Firebase project: see "Image uploads" below.
4. **Payments** last. Live payments need the live database: on Vercel an in-memory store is lost
   between requests, so an order would vanish before Paystack could confirm it.

After each flip, run the smoke test at the bottom. To go back, set the variable to `mock` (or delete
it) and redeploy. Data is not copied back.

## Email: Mailtrap (`MAIL_MODE=live`)

- [ ] Create a Mailtrap account. **Email Sending** -> add your domain -> add the SPF, DKIM and DMARC
      records at your domain registrar -> wait until the domain shows **Verified**.
- [ ] **Settings -> API Tokens**: create a token that can send for that domain.
- [ ] Set `MAILTRAP_API_TOKEN` and `MAIL_FROM` (for example `Belluxe Studios <hello@your-domain.com>`).
      The sender address must be on the verified domain.
- [ ] To test without emailing real people, create an **Email Testing** inbox, use a token that can
      access it, and set `MAILTRAP_INBOX_ID` to the inbox id. Mail then lands in that inbox.
- [ ] Set `MAIL_MODE=live`. Trigger a sign-up, a newsletter subscription and a test order, and check
      the inbox shows welcome, discount code and order confirmed emails.
- [ ] Production: delete `MAILTRAP_INBOX_ID` so mail goes to real customers.

`send()` throws if Mailtrap refuses a message. The order and newsletter code catches that and logs it,
so a mail outage never blocks a payment.

## Payments: Paystack (`PAYMENTS_MODE=live`)

- [ ] Create a Paystack business account. Stay in **Test mode** until everything works.
- [ ] **Settings -> API Keys & Webhooks**: copy the test secret key (`sk_test_...`) into
      `PAYSTACK_SECRET_KEY`. The public key (`NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`) is only needed if you add
      Paystack's popup later.
- [ ] Set the **Test Webhook URL** to `https://<your-domain>/api/payments/webhook`.
      Paystack cannot reach `localhost`: for local testing use a tunnel (ngrok or cloudflared), or rely on
      the return page alone (it verifies the payment itself, so an order still completes without the webhook).
- [ ] Set `PAYMENTS_MODE=live`. Place an order and pay with a Paystack test card
      (see "Test cards" in Paystack's docs). Check the order turns **paid**, stock drops, and the
      order-confirmed email arrives.
- [ ] Go live: finish Paystack's business verification and add the settlement bank account.
      Then swap in the **live** secret key (`sk_live_...`) and register the **Live Webhook URL** (same path).
      Use test keys on Vercel Preview and live keys on Production only.

What the adapter guarantees: prices are recomputed on the server; amounts go to Paystack in kobo and come
back in naira; the webhook is accepted only if its HMAC-SHA512 signature matches the raw body; processing is
idempotent, so Paystack's retries are safe. Currency is NGN only; supporting USD needs a code change and the
USD channel enabled on your Paystack account.

## Database and sign-in: Firebase (`DATA_MODE=live`, `AUTH_MODE=live`)

The detailed, ordered checklist lives at the top of `src/lib/services/db/firebase-admin.ts`. In short:

- [ ] Firebase console: create the project, add a **Web app** (gives the `NEXT_PUBLIC_FIREBASE_*` values).
- [ ] **Authentication -> Sign-in method**: enable **Google** and **Email/Password**. Add `localhost`, your
      `*.vercel.app` preview domain and your production domain under **Settings -> Authorized domains**.
      Fill in the Google consent screen (app name, support email, logo).
- [ ] **Firestore Database**: create it in production mode, in a region near your customers. Publish the rules
      shown in `src/lib/services/db/firestore.ts`.
- [ ] **Project settings -> Service accounts -> Generate new private key**. Put the JSON values in
      `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (server-only).
- [ ] `pnpm add firebase-admin firebase`.
- [ ] Implement the two functions in `src/lib/services/db/firebase-admin.ts` (the snippet is in that file,
      about ten lines). This is the only server code left to write.
- [ ] Browser side of "Continue with Google": the `GoogleButton` in `src/app/(frontend)/auth-forms.tsx` has a
      `TODO(firebase)` with the exact three steps (popup, ID token, hidden field).
- [ ] Copy the catalog into Firestore. Do **not** copy the mock's sample orders, customers or subscribers.
      One-off script, run once after connecting:

      ```ts
      // scripts/seed-firestore.ts  (run: pnpm dlx tsx scripts/seed-firestore.ts)
      import firestoreDb from '../src/lib/services/db/firestore'
      import { buildSeed } from '../src/lib/services/db/seed'
      const seed = buildSeed()
      for (const p of seed.products) await firestoreDb.saveProduct(p)   // replace the placeholder prices first
      for (const c of seed.campaigns) await firestoreDb.saveCampaign(c)
      await firestoreDb.saveSettings(seed.settings)
      ```

      Prices in the mock are the USD placeholders from `seed-data.ts` scaled to naira. Set the real naira
      prices and stock counts in the admin after seeding.
- [ ] Make yourself an admin: with the Admin SDK run `setCustomUserClaims(uid, { role: 'admin' })`
      for your account, then sign out and back in.
- [ ] Set `DATA_MODE=live` and `AUTH_MODE=live`, redeploy, and run the smoke test.

Back-in-stock alerts (the "notify me" button on a sold-out piece) and the contact form inbox need **no
external setup**: they are two extra Firestore collections (`stockAlerts`, `messages`) created on first
write, and the emails they send go through the same Mail service as everything else.

Two things to verify the first time, since this code was written against the SDK's documented API but has
not run against a real project: `adjustStock` (a transaction, so overselling is impossible) and the session
cookie round trip (`createSessionCookie` needs an ID token issued in the last 5 minutes).

## Image uploads: Firebase Storage (`STORAGE_MODE=live`)

Admin product photos are saved through the `Storage` service. In mock mode they land in `.data/uploads/`
(or in memory where the disk is read-only) and are served by `/api/uploads/<name>`: images only (PNG, JPG,
WebP, GIF, AVIF; no SVG), up to 8 MB, content checked against the file's magic bytes. On Vercel the mock keeps
files in memory, so uploads vanish between requests: do not rely on it in production.

`storage/firebase.ts` is a written skeleton (it throws `Firebase not connected: ...` until finished). Same
Firebase project and same `firebase-admin` install as the database:

- [ ] Firebase console -> **Storage** -> Get started. Note the bucket name
      (`<project-id>.firebasestorage.app`, or `<project-id>.appspot.com` on older projects).
- [ ] Set `FIREBASE_STORAGE_BUCKET` to that name (server-only).
- [ ] Make the images publicly readable: Google Cloud console -> Cloud Storage -> your bucket -> Permissions ->
      Grant access -> `allUsers` with role **Storage Object Viewer**. Publish Storage rules that deny browser
      writes (`allow write: if false`); the server writes with the Admin SDK, which ignores rules.
- [ ] Implement `storageBucket()` in `src/lib/services/db/firebase-admin.ts` (snippet and `storageBucket`
      option for `initializeApp` are in that file, checklist step 10).
- [ ] Set `STORAGE_MODE=live`, upload a product image in the admin, and check it loads from
      `https://storage.googleapis.com/<bucket>/products/...`.

Photos already uploaded in mock mode are not copied: re-upload them after going live.

## Firestore security rules (owner action, once)

`firestore.rules` in the repo root denies every browser read and write. The app only reaches Firestore through the
Firebase Admin SDK, which ignores rules, so nothing in the app changes. Without published rules, a new Firestore
database can sit in "test mode" (open to anyone with the project's public web config), so do this before launch:

- [ ] Firebase console -> **Firestore Database** -> **Rules** -> paste the contents of `firestore.rules` -> **Publish**
      (or, with the Firebase CLI logged in: `firebase deploy --only firestore:rules`).
- [ ] Check it: in the Rules tab, open the **Rules playground**, simulate a `get` on `/orders/anything` as an
      unauthenticated and as an authenticated user: both must be **denied**. Then place a test order and open the
      admin: both must still work (the Admin SDK is unaffected).

There is no `storage.rules` yet (Firebase Storage is not set up); when it is, publish rules that deny browser writes.

## Build guard (production builds fail until you are live)

`pnpm build` first runs `scripts/check-services.mjs` (the `prebuild` script). **Only when
`VERCEL_ENV=production`** it exits with an error, and Vercel stops the deploy, if:

- any of `DATA_MODE`, `AUTH_MODE`, `PAYMENTS_MODE`, `MAIL_MODE`, `STORAGE_MODE` is not `live`, or
- all are live but `NEWSLETTER_SECRET` or `SESSION_SECRET` is missing (generate each with
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

Local development, local builds and Vercel **Preview** deployments are never blocked. For a deliberate public
demo on mock services set `ALLOW_MOCK=1`, which skips the guard. Because the guard runs before every
production build, the very first production deploy must either be fully configured or carry `ALLOW_MOCK=1`.

## Webhook signature helpers

`Payments.parseWebhook()` returns `null` both for a bad signature and for a valid event the app does not
handle (the interface has a single "nothing" value). To answer **401** to the first and **200** to the second,
check the signature before parsing:

- `isValidPaystackSignature(rawBody, signature)` in `src/lib/services/payments/paystack.ts`: HMAC-SHA512 of
  the exact raw body under `PAYSTACK_SECRET_KEY`, constant-time compare.
- `isValidMockSignature(rawBody, signature)` in `payments/mock.ts` (also exported there as
  `isValidPaystackSignature`): true for the mock checkout's `x-mock-signature: ok`.
- `isValidWebhookSignature(rawBody, signature)` from `@/lib/services`: picks between the two by
  `PAYMENTS_MODE`. Use this one in the webhook route.

## Vercel

- [ ] Push the repo to GitHub and import it in Vercel (framework preset Next.js, pnpm).
- [ ] Add every variable from `.env.example` to **Production and Preview**. Never put a secret behind a
      `NEXT_PUBLIC_` name.
- [ ] `FIREBASE_PRIVATE_KEY`: paste it with its `\n` sequences intact.
- [ ] Set `NEXT_PUBLIC_SITE_URL` to the real URL (production: `https://your-domain.com`).
- [ ] Add the custom domain. Then add it to Firebase **Authorized domains**, to the Mailtrap sending
      domain, and use it in the Paystack webhook URL.
- [ ] Set `NEWSLETTER_SECRET` and `SESSION_SECRET` (random 32-byte hex strings) on Production.
- [ ] Leave `ALLOW_MOCK` unset on Production. While any service is still `mock`, the production build fails
      (see "Build guard"), and if it ever runs the server logs a loud warning and the `/dev` pages return 404.
      `ALLOW_MOCK=1` is only for a deliberate public demo.
- [ ] Redeploy after changing variables. `NEXT_PUBLIC_*` values are baked in at build time.

## Smoke test (after each flip and before launch)

1. Sign up with email and password; sign out and in again. Sign in with Google.
2. Subscribe from the popup; the 5% code email arrives; the code works once, on a first order, for that email.
3. Add two products to the bag, check out as a guest and again signed in; pay with a test card.
4. The order shows **paid**; stock fell by the quantities bought; the confirmation email arrived.
5. In the admin, mark the order **shipped** (add a tracking number) and then **delivered**; each sends its email.
6. Cancel a paid test order: stock is restored.
7. Open `/account`: the order, its timeline, the 5% cue and the referral link are all there.
8. Try to buy more than the stock: checkout refuses. Replay the same webhook twice: stock changes once.
9. Visit `/admin` as a customer (refused) and signed out (sent to login).

## What only exists in mock mode

- `/dev/outbox`, `/dev/pay`, `/dev/reset`, `/api/uploads/<name>` and the "Mock mode" badge. They disappear when their service is live.
- The seeded accounts `admin@belluxe.test` / `admin1234` and `customer@belluxe.test` / `customer1234`,
  the sample orders, subscribers and discount codes, and the USD-to-naira scaling of the placeholder prices
  (`MOCK_PRICE_SCALE`).
- Sample contact messages and back-in-stock requests (for the sold-out snapback hat), so the admin inbox and alerts views have data.
- Local persistence in `.data/` (git-ignored, uploads in `.data/uploads/`). To reset the mock database and passwords, stop the dev
  server, delete that folder and start it again. To re-seed a server that is already running, raise
  `SEED_VERSION` in `src/lib/services/db/seed.ts` instead.
