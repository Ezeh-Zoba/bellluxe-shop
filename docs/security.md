# Security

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


