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
