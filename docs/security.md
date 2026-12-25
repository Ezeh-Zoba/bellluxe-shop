# Security

Topics: Bot protection (BotID), Rate limiting, Email verification, Security headers (CSP, Firestore rules).

## Bot protection (BotID)

Vercel BotID checks that a request really comes from a browser a person is using. It is invisible (no CAPTCHA) and only works on a Vercel deployment.

**What is protected** (the list lives in `src/instrumentation-client.ts`, the server checks in `src/lib/domain/bot.ts`):

- Route handlers: `POST /api/checkout`, `/api/contact`, `/api/newsletter`, `/api/stock-alerts`, `/api/track-order`. A bot gets HTTP 403 `{ ok: false, error: "We couldn't verify this request. Please refresh the page and try again." }`.
- Server actions in `src/app/(frontend)/_actions/auth.ts`: sign-up, password login, the Google token handoff and forgot-password. A server action posts to the page that renders the form, so the protected paths are `/login`, `/signup` and `/forgot-password` (POST). A bot gets the same message as a form error.
- Not protected on purpose: `/api/payments/webhook`, `/api/payments/callback` (Paystack calls them server to server), GET pages, the admin.

**Dashboard setup.** Basic BotID is free on every plan and needs no dashboard setup: deploying this code is enough. **Deep Analysis** (stronger detection) is optional and paid: in the Vercel project open Firewall > Rules and turn on "Vercel BotID Deep Analysis" (or `vercel firewall rules update bot-id --action deep-analysis`, which stages the change until it is published). On Pro it is billed per `checkBotId()` call (about $1 per 1,000 calls at the time of writing: check Vercel's pricing page). If it is switched on, also add `advancedOptions: { checkLevel: 'deepAnalysis' }` to the matching entries in `initBotId` and to `checkBotId()` in `bot.ts`, otherwise verification fails.

**Seeing blocked requests.** Vercel project > Firewall > traffic view, filtered to BotID (Observability Plus adds metrics). The app also logs `[botid] check failed, allowing the request` when the check itself errors.

**How it behaves.** It blocks only when BotID positively says the request is a bot and not a verified good bot (search engines and the like). If the BotID call errors, the request is allowed and a warning is logged (fail open). Local `pnpm dev` and mock mode always count as human, and `initBotId` does nothing in `next dev`. `curl`, Postman and the address bar are reported as bots on a deployment: test from the site itself.

**Loosening it.** Remove the path from the `protect` list in `src/instrumentation-client.ts` (a path that is still checked on the server but no longer listed is always reported as a bot, so also remove the matching `botBlockedResponse()` / `isBlockedBot()` call). To turn BotID off everywhere, make `isBlockedBot()` in `src/lib/domain/bot.ts` return `false`.


## Rate limiting

Public endpoints and the sign-in forms are limited per client IP. The counters are shared by every Vercel serverless
instance, because they live in the database service, not in process memory (a per-instance counter caps nothing when
Vercel runs many instances).

**Design**

- `Db.hitRateLimit(key, limit, windowMs)` in `src/lib/services/contracts.ts`, implemented in both adapters.
  It is a fixed window aligned to the clock: it counts the call as one hit and returns `{ ok, remaining, retryAfterSec }`.
  Once more than `limit` hits land in a window, `ok` is false until the window ends.
- Live (`db/firestore.ts`): one document in the `rateLimits` collection per (key, window), with the id
  `sha256(key + ":" + window start)`, so IP addresses are never stored in plain text. One transaction per call (one read,
  at most one write). A caller already over the limit costs a read only. The document holds `{ count, expiresAt }`,
  where `expiresAt` is a Firestore Timestamp one minute after the window ends.
- Mock (`db/mock.ts`): an in-memory map with the same counting (`db/rate-window.ts` is shared), not written to
  `.data/mock-db.json`.
- `rateLimit()` in `src/lib/domain/rate-limit.ts` is async and calls `getDb().hitRateLimit`. It **fails open**: if the
  database call throws, the request is allowed and a warning is logged, so a limiter outage cannot take checkout or sign-in down.
- Routes answer `429` with a `Retry-After` header. The sign-in server actions return the usual form error
  ("Too many attempts. Please wait a few minutes and try again.").

**Limits** (per IP; override with the env var, see `.env.example`)

| Where | Default | Window | Env var |
| --- | --- | --- | --- |
| `POST /api/checkout` | 30 | 10 min | `CHECKOUT_RATE_LIMIT` |
| `POST /api/contact` | 5 | 10 min | `CONTACT_RATE_LIMIT` |
| `POST /api/newsletter` | 10 | 10 min | `NEWSLETTER_RATE_LIMIT` |
| `POST /api/stock-alerts` | 10 | 10 min | `STOCK_ALERT_RATE_LIMIT` |
| `POST /api/track-order` | 10 | 10 min | `TRACK_ORDER_RATE_LIMIT` |
| Sign in (`loginAction`) | 20 | 15 min | `LOGIN_RATE_LIMIT` |
| Sign up (`signupAction`) | 10 | 1 hour | `SIGNUP_RATE_LIMIT` |
| Forgot password (`forgotAction`) | 5 | 1 hour | `FORGOT_RATE_LIMIT` |

Admin server actions are not limited here (they require the admin role).

**Owner action: enable a Firestore TTL policy.** Old window documents are never deleted by the app. In the Firebase
console, go to Firestore -> Indexes -> TTL (or run `gcloud firestore fields ttls update expiresAt
--collection-group=rateLimits --enable-ttl`) and add a policy on collection group `rateLimits`, field `expiresAt`.
Without it the documents are small and harmless, but they accumulate.

**Limits of this design.** Fixed windows allow a burst of up to twice the limit across a window boundary. The client IP
comes from `x-forwarded-for`, which Vercel sets itself; behind another proxy, check that header is trustworthy first.

## Email verification

Email + password accounts get a verification email right after sign-up. Google accounts arrive verified.

- **Not required.** Unverified customers can sign in, shop and check out (blocking would lose orders). The account area
  shows a calm "Please verify your email" notice with a **Resend email** button; once verified it shows "Email verified".
- **Sending.** `signupAction` calls `Auth.sendVerificationEmail()` after the account exists. A mail failure is logged and
  never fails the sign-up; the customer can resend. The adapter only ever acts on the signed-in user's own account.
- **Cooldown.** Resend is refused for 60 seconds after the last email (`users/{uid}.verificationSentAt`, stamped before
  sending so two quick clicks cannot both send; restored if the send fails).
- **Live.** The link is `generateEmailVerificationLink(email, { url: <origin>/account })`, sent as our branded `verify`
  email through the Mail service. Firebase's hosted action page marks the user verified and offers "Continue" to
  `/account`. Our user document is reconciled lazily: `Auth.syncEmailVerified()` runs when an account page renders and
  our record still says "not verified", asks Firebase once, and saves the document if Firebase says yes. Add the
  production domain under Authentication -> Settings -> Authorized domains or Firebase refuses the continue URL.
- **Mock.** The link goes to `/dev/verify-email?token=...` (HMAC-signed with `SESSION_SECRET`, bound to the user id and
  email, valid 3 days). It is listed in `/dev/outbox`, marks the user verified and redirects to `/account`. The route is
  hidden on a real production deployment like the other `/dev` tools.
- **Why it matters.** A verified email is the safe basis for linking a later Google sign-in to the same address
  (with "One account per email" on in Firebase), so an attacker cannot pre-register someone else's email and inherit
  their Google account.

## Security headers

Set for every route in `next.config.ts` (`headers()`), in one place, so the dev server, previews and production all send
the same policy. Strict-Transport-Security is not set here: Vercel already sends it.

| Header | Value | Why |
| --- | --- | --- |
| `Content-Security-Policy` | see below | Limits where scripts, frames, images and connections may come from |
| `X-Frame-Options` | `DENY` | No one can frame the site (clickjacking). Also `frame-ancestors 'none'` in the CSP |
| `X-Content-Type-Options` | `nosniff` | Browsers must not guess a file's type |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Other sites only see our origin, never full URLs (order numbers, tokens) |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(self)` | Nothing here uses the camera, microphone or location |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` | **Must not be `same-origin`**: Google sign-in is a popup (`signInWithPopup`) and needs its link back to the page |

**The policy** (production; the dev server additionally allows `'unsafe-eval'` in `script-src`, and production adds
`upgrade-insecure-requests`):

```
default-src 'self';
script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://js.paystack.co https://*.paystack.com;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
img-src 'self' data: blob: https:;
media-src 'self' blob: https:;
font-src 'self' data: https://fonts.gstatic.com;
connect-src 'self' https://*.googleapis.com https://apis.google.com https://accounts.google.com https://*.firebaseapp.com https://*.firebaseio.com wss://*.firebaseio.com https://*.paystack.com https://*.paystack.co <Firebase auth domain>;
frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com https://www.instagram.com https://accounts.google.com https://*.firebaseapp.com https://*.googleapis.com https://checkout.paystack.com https://*.paystack.com https://*.paystack.co <Firebase auth domain>;
worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; upgrade-insecure-requests
```

(`<Firebase auth domain>` is `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, added only when set and a plain hostname.)

- **`'unsafe-inline'` for scripts is deliberate.** Next injects inline bootstrap scripts and the app has an inline theme
  script. A nonce-based policy would force every page to render dynamically (no static or cached pages), so it is not
  used. The protection that remains: no external script host beyond the list, no `object-src`, no `base-uri` hijack,
  no framing. Moving to nonces later means a `proxy.ts` and dynamic rendering: a real cost, decide it separately.
- `form-action` is intentionally not set (sign-in and checkout redirect through Google and Paystack).
- Videos shown on the home page are set in Admin > Settings: YouTube, Vimeo and Instagram links become iframes (hosts
  above), a direct https video file plays through `media-src https:`.
- Vercel BotID only needs same-origin script and connect access, which `'self'` covers.

**When something breaks.** A blocked resource shows in the browser console as "Refused to ... because it violates the
following Content Security Policy directive". Add the host to the matching directive in `next.config.ts`, restart
`pnpm dev` (header changes need a restart) and reload. Typical future additions: a new embed host (`frame-src`), a
payment or analytics script (`script-src` and `connect-src`), a font host (`style-src` and `font-src`). Vercel's preview
toolbar and comments (`vercel.live`) are not allowed; if you want them on previews, add `https://vercel.live` to
`script-src`, `connect-src`, `img-src` and `frame-src` for non-production builds only.

**Check a deployment.** `curl -sI https://<site>/ | grep -i -E "content-security|x-frame|cross-origin|permissions|referrer"`
(on a protected preview use `vercel curl`). After a release, sign in with Google once and view the home film.

**Firestore rules.** `firestore.rules` denies all browser access to Firestore (the app uses the Admin SDK, which ignores
rules). It must be published once by the owner: see "Firestore security rules" in `docs/going-live.md`.

## Admin two-factor sign-in

Every admin account needs a second step after signing in (Google or password): a 6-digit code from an authenticator app
(Google Authenticator, Authy, 1Password, Microsoft Authenticator). It is built into the app (TOTP, RFC 6238), because
Firebase's own multi-factor sign-in needs the Identity Platform upgrade (a paid plan). Customers are not affected.

**What is enforced, and where.** `getAdminAccess()` in `src/app/(admin)/_lib/guard.ts` is the single check used by the admin
layout, the admin page and every admin server action. An admin without a valid proof gets access kind `mfa`, never `ok`:
the layout then renders only the code screen (or the set-up screen) and loads nothing from the admin; every server action
throws `Forbidden`, so a leftover tab or a hand-made request cannot act without the proof.

**Enrolment (mandatory).** The first admin sign-in after this shipped shows "Set up two-step sign-in". The admin presses
Start set-up, scans the QR code (or types the key shown in groups of four), and enters the first 6-digit code. Then 8
single-use recovery codes are shown **once**; the admin must tick "I have saved these recovery codes" to continue. The
admin is already authenticated at that point, so nobody can be locked out by the rollout. Later sign-ins show "Enter your
6-digit code", with "Use a recovery code" as the fallback.

**What is stored** (on the admin's `users` document, never sent to the browser; see `withoutMfa()` in `src/lib/domain/mfa.ts`):

| Field | Purpose |
| --- | --- |
| `totpSecret` | The authenticator secret, encrypted with AES-256-GCM (`iv.tag.ciphertext`, base64url). The key is derived from `SESSION_SECRET` with HKDF, a separate key per purpose. |
| `totpEnabledAt` | Set when the first code was confirmed. A secret without it is not an enrolment. |
| `totpLastStep` | Time step of the last accepted code. A code for that step or an older one is refused, so a code cannot be replayed. |
| `totpRecoveryHashes` | sha256 hashes of the unused recovery codes. The codes themselves are never stored. |
| `totpFailCount`, `totpFailAt`, `totpLockedUntil` | Wrong-code counter, when its 10-minute window began, and the lockout end. |

**The proof cookie.** After a correct code the server sets `bl_mfa` (httpOnly, SameSite=Lax, Secure in production): the user
id, an expiry 12 hours ahead and an HMAC-SHA256 signature (key derived from `SESSION_SECRET`). It is verified in constant
time, only counts for that user and that enrolment, and is cleared at sign-out. It is shorter than the 14-day sign-in
session, so an admin enters a code about once a day. A code is valid for the current 30-second step and one step either side.

**Wrong codes.** Five wrong codes (authenticator or recovery) in 10 minutes stop all attempts for that account for 10
minutes, even with a correct code. The counters live on the user document, so they hold across serverless instances. Reusing a
code that was already accepted is refused with its own message and is not counted as a wrong guess.

**Lost phone and recovery codes.** The site owner runs, on a computer with `.env.local`:

```
node --env-file=.env.local scripts/reset-admin-2fa.mjs admin@your-domain.com
```

It deletes the `totp*` fields from that admin's Firestore document (nothing else changes). At the next admin sign-in they
set it up again with a new key and new recovery codes. Old proof cookies stop working. Rotating `SESSION_SECRET` also
makes stored secrets unreadable: every admin then sees "authenticator secret can no longer be read" and needs this reset.

**Mock mode and tests.** The mock admin (`admin@belluxe.test`) goes through the same screens. `e2e/admin-mfa.ts` completes them
inside `signInAsAdmin()` with real codes computed from the secret (kept in the git-ignored `.data/e2e-admin-totp.json`, or
decrypted from `.data/mock-db.json`), so no spec needs a bypass and the app has none. `POST /dev/reset-admin-2fa` (mock
database and mock sign-in only, hidden on a real production deployment) clears the mock admin's enrolment for the tests.
Unit tests: `tests/totp.test.ts` (RFC 6238 vectors, window, replay, encryption, cookie, recovery codes, lockout).

**Known limits.**
- This is app-level TOTP, not Firebase MFA: Firebase itself still lets a password or Google sign-in create a session; the second
  step is enforced by this app's admin routes and actions. Anything that reads Firestore with the Admin SDK outside the admin
  area is not behind it.
- Anyone who can read both the database and `SESSION_SECRET` can decrypt the authenticator secrets. Keep that variable
  server-only.
- The one-time recovery codes cannot be shown again. If they are lost but the phone still works, there is no screen to
  regenerate them yet; run the reset script and enrol again.
- The replay and lockout counters are read-then-written on the user document; two truly simultaneous requests could both pass
  once (a per-instance lock narrows it). A guess still needs the 6-digit code, and the window is 90 seconds.

## Google and password accounts on one email

Firebase's "One account per email address" setting (Authentication > Settings > User account linking) must stay **on**. With it on:

- **Google sign-in on an email that already has a password account** signs in to the same account (same uid, orders and addresses).
  If that password account's email was **not verified**, Firebase removes its password sign-in method, so only Google works
  afterwards (the password form then says "This account signs in with Google..."). If the email **was verified**, both ways keep working.
  `auth/firebase.ts` mirrors this into the stored user (`provider`, `emailVerified`) the next time that person signs in with Google.
- **Signing up with a password on an email that already uses Google** is refused with a message that points to "Continue with Google".
- **A password tried on a Google-only account** gets the same pointer instead of "incorrect password".

The mock adapter behaves the same way (see `e2e/flows/google-account-link.spec.ts`). The live behaviour of Firebase itself has not been
exercised against the real project from here: try it once with a throwaway email after deploying.
