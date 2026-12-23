# Plan: toast messages and loaders across the app

Status: draft for review. Nothing in this plan has been built yet.

## 1. What the app has today

| Area | Feedback today | Loading today |
| --- | --- | --- |
| **Admin** | A real toast system already exists: `ToastProvider`, `useToast` and `useAction` in `src/app/(admin)/admin/[[...section]]/ui.tsx`. It is used by most admin screens. | `loading.tsx` with skeletons for the whole admin frame. Buttons use `disabled={pending}`. |
| **Storefront** | No shared toast. `storefront.tsx` has its own one-off `notify()` (7 uses: wishlist, bag moves). Everything else shows its message inline in the form, or nothing. | No `loading.tsx` for the storefront at all (only `not-found.tsx`). Forms swap the button text ("Signing in…", "Creating account…", "Sending…"). Sign-out disables its button. No page-level loader. |
| **Server actions** | 3 storefront files (`auth.ts`, `account.ts`, `checkout.ts`) return a `FormState` (`ok`, `message`, `error`, `fieldErrors`). 2 admin files return `ActionResult`. | n/a |
| **API routes** | `/api/checkout`, `/api/contact`, `/api/newsletter`, `/api/stock-alerts`, `/api/track-order` are called with `fetch` from client components. Each component handles its own result differently. | n/a |

So the work is: (a) lift the admin toast into one shared component used by both halves, (b) give the storefront everything the admin already has, and (c) add loaders where nothing exists (route changes, sign-in, sign-out).

## 2. Rules (so it stays consistent)

**When to use a toast, an inline message, or both**

| Situation | What the user sees |
| --- | --- |
| Action worked and the user stays on the page (saved profile, added address, copied, subscribed, wishlist) | Success toast. |
| Action worked and the page changes (sign in, sign up, sign out, order placed) | Success toast shown **after** the new page loads (see "flash" in section 3). |
| Field problem (bad email, missing size) | Inline error under the field, plus the existing summary. No toast. |
| Whole-action failure (wrong password, payment could not start, network down, server error) | Error toast **and** the existing inline message when the form already has one (so a screen reader and a missed toast both still work). |
| Background or silent action (cookie consent, theme, bag stored in localStorage) | Nothing, except a toast when the user clicked something with no visible result. |

**Copy rules.** Success: short, past tense, says what happened ("Address saved", "Signed in. Welcome back."). Error: says what to do next ("Could not save. Check your connection and try again."). Never show raw server or Firebase error text.

**Behaviour.** Up to 3 stacked. Success auto-dismisses after about 3 s, errors after about 7 s, both have a close button and pause on hover or focus. Error uses `role="alert"`, success uses `role="status"`. Respect `prefers-reduced-motion`. On mobile, sit above the bag bar and the cookie banner. Never cover the checkout "Pay" button.

## 3. Architecture

### 3.1 One shared toast (no new dependency)
- Move the admin `ToastProvider` and `useToast` into `src/components/toast.tsx` and extend it: queue/stack, `toast.success()`, `toast.error()`, `toast.info()`, optional action button ("Undo", "View bag"), close button, pause on hover.
- Keep the top-layer `popover="manual"` approach from the admin version. It is the reason toasts show above open sheets and dialogs.
- Mount it once in `src/app/(frontend)/layout.tsx` and once in `src/app/(admin)/layout.tsx`. Remove `ToastProvider` from `admin-app.tsx` and re-export from `ui.tsx` so existing admin imports keep working.
- Replace `notify()` in `storefront.tsx` with `useToast()`.
- Alternative considered: the `sonner` package. It would do the same job in fewer lines, but it adds a dependency and a second look. Recommendation: build on the admin version, since it already matches the design and handles the top layer.

### 3.2 One way to run an action (`useSubmit`)
- A storefront twin of the admin `useAction`: `run(call, { success, error })` tracks `pending`, toasts a failure, toasts the success text, and optionally navigates or refreshes. Lives in `src/components/use-submit.ts`.
- For forms that use `useActionState`: a small `useFormToast(state)` hook that watches the returned `FormState` and fires the toast once per result (`message` becomes a success toast, `error` becomes an error toast). This means `auth.ts`, `account.ts` and `checkout.ts` need **no changes** to their return shape, which keeps the diff small.
- For `fetch` calls to `/api/*`: one helper `postJson(url, body)` returning `{ ok, data, error }` with a network and timeout fallback, so the 5 call sites stop re-implementing it.
- Add `error` handling for the unexpected case (a thrown action): the hook catches it and shows "Something went wrong. Please try again."

### 3.3 Messages that must survive a redirect ("flash")
Sign-in, sign-up, sign-out and order placement all navigate away, so a normal toast would be destroyed with the old page.
- Store a short-lived, **non-httpOnly** cookie `belluxe-flash` (`{ text, tone }`, 60 s) from the client just before `router.push`, and read and clear it in the toast provider on mount.
- **Important:** read it on the client, not in the server layout. Reading cookies in a server layout would turn every fixed page into `ƒ (Dynamic)` and fail the delivery check in `AGENTS.md`.
- No secrets or user data go in it, only the message text.

### 3.4 Loaders (four layers)
1. **Route loading screens.** Add `loading.tsx` with skeletons that match each page: storefront root (generic), `shop`, `account`, `checkout`, `track-order`, `order-confirmation`. The admin one already exists. Reuse the existing `.skeleton` shimmer class in `styles.css`.
2. **Top progress bar on navigation.** A thin bar under the header that starts on link click and ends when the route renders. Use Next's link-status hook (to be confirmed against `node_modules/next/dist/docs/` before building, since this Next version has breaking changes). Also covers the admin sidebar.
3. **Button loaders.** A shared `<Spinner />` and `<SubmitButton pending>` (disabled, `aria-busy`, spinner plus the existing "…ing" label, width held so the button does not jump). Replace the hand-written pending text in the forms.
4. **Auth transition overlay.** Signing in, signing up, signing out and the Google popup change the whole header and account state, so a button spinner is not enough. A full-page translucent overlay with spinner and text ("Signing you in…", "Signing you out…") from the moment of the click until the new page has rendered, with a 10 s failure fallback that removes it and shows the error toast. This is the one place to be strict about, so there is no flash of the wrong signed-in state.

## 4. Action-by-action inventory

### Storefront

| Action | Success toast | Error toast | Loader |
| --- | --- | --- | --- |
| Sign in (`loginAction`) | "Signed in. Welcome back." (flash) | "Wrong email or password." / "Could not sign in. Try again." | Overlay + button |
| Create account (`signupAction`) | "Account created. Check your email." (flash) | e.g. "That email already has an account." | Overlay + button |
| Google sign-in (`googleAction`) | "Signed in with Google." (flash) | "Google sign-in was cancelled" / "…not enabled for this address" | Overlay + button |
| Sign out (`signOutQuietAction`) | "Signed out." (flash) | "Could not sign you out. Try again." (replaces the sr-only text) | Overlay |
| Forgot password (`forgotAction`) | "Reset link sent if the email exists." | "Could not send. Try again." | Button |
| Save profile (`saveProfileAction`) | "Profile saved." | "Could not save your profile." | Button |
| Add / update / remove / default address | "Address saved / updated / removed / set as default." | "Could not save the address." | Button |
| Send reset link from account (`sendResetLinkAction`) | "Reset link sent." | "Could not send the link." | Button |
| Add to bag, remove, change size, quantity | "Added to bag" with a "View bag" action; "Removed" with "Undo" | "Pick a size first." / "Only N left." | None (instant) |
| Wishlist add / remove / move to bag | Exists today ("Saved to wishlist"…). Move to shared toast. | n/a | None |
| Reorder ("Buy again") | "Added N items to your bag." | "Some items are no longer available." | Button |
| Checkout: quote (`previewQuoteAction`) | None | "Could not calculate delivery. Check the address." | Inline spinner on totals |
| Checkout: place order (`/api/checkout`) | None (the next page confirms) | "Could not start payment. You have not been charged." | Overlay "Taking you to payment…" |
| Order confirmation (payment verified) | "Payment confirmed. A receipt is on its way." | "We could not confirm payment yet. We will email you." | Page skeleton + "Confirming your payment…" |
| Track order (`/api/track-order`) | None (result shown) | "No order matches those details." | Button |
| Contact form (`/api/contact`) | "Message sent. We will reply soon." | "Could not send. Try again or email us." | Button |
| Newsletter popup / footer (`/api/newsletter`) | "You are in. Check your email for 5% off." | "Could not subscribe." / "You are already subscribed." | Button |
| Stock alert (`/api/stock-alerts`) | "We will email you when it is back." | "Could not save your alert." | Button |
| Review submit | "Thanks. Your review is awaiting approval." | "Could not submit your review." | Button |
| Referral / copy buttons | "Copied." | "Could not copy." | None |
| Cookie consent | None | None | None |

### Admin (unify, fill gaps)
All 25 actions in `actions.ts` and `marketing-actions.ts` already go through `useAction` or `useToast` for most screens. The work here is an audit: every action gets a success message (product create, update, delete, stock, collections, order status and tracking, settings, newsletter save, send, test send, delete, subscribers, messages, discounts), failures get the same copy style, long ones (**send newsletter**, **upload image**, **save settings**) get a visible progress state, and destructive ones get an "Undo" where it is realistic (archive product, mark message read).

## 5. Implementation phases

| Phase | Scope | Main files | Done when |
| --- | --- | --- | --- |
| 0 | Read the Next.js docs bundled in `node_modules/next/dist/docs/` for `loading.tsx`, link status and Suspense, as `AGENTS.md` requires. | n/a | Notes added to this file. |
| 1 | Shared toast, `useSubmit`, `useFormToast`, `postJson`, `Spinner`, `SubmitButton`, `.sr-only` live regions. Admin re-exports it. | `src/components/toast.tsx`, `use-submit.ts`, `spinner.tsx`; `ui.tsx`, `admin-app.tsx`, both layouts | Admin behaves exactly as before; storefront can call `useToast()`. |
| 2 | Auth: forms, overlay, flash cookie, sign-out. | `auth-forms.tsx`, `sign-out-button.tsx`, `_actions/auth.ts` (no shape change), a new `auth-overlay.tsx`, `use-session.ts` | Sign in, sign up, Google and sign out each show overlay then toast on the new page. |
| 3 | Account area: profile, addresses, password reset, reorder, rewards. | `account-forms.tsx`, `rewards-client.tsx`, `reorder-button.tsx`, `account-nav.tsx` | Every account action toasts and shows a button loader. |
| 4 | Checkout and orders: checkout flow, confirmation, track order. | `checkout-flow.tsx`, `order-confirmation-client.tsx`, `track-order-form.tsx` | No path leaves the user with a silent failure. |
| 5 | Content forms and bag: contact, newsletter popup and footer, stock alerts, reviews, wishlist, bag. | `extra-pages.tsx`, `newsletter-popup.tsx`, `newsletter-client.ts`, `product-help.tsx`, `reviews-page.tsx`, `storefront.tsx`, `bag-parts.tsx` | `notify()` is gone; one toast style. |
| 6 | Route loaders: `loading.tsx` files and the top progress bar. | new `loading.tsx` in storefront root, `shop`, `account`, `checkout`, `track-order`, `order-confirmation`; `navigation-progress.tsx`; `styles.css` | Slow navigations show a skeleton and the bar. |
| 7 | Admin audit and gaps. | `actions.ts`, `marketing-actions.ts`, admin screens | Table in section 4 fully ticked. |
| 8 | Verify. | n/a | See section 6. |

Phases 2 to 5 are independent after phase 1, so they can be built in parallel (each touches different files). Phase 6 is independent of all of them.

## 6. Verification

- `tsc --noEmit` clean after each phase.
- Existing e2e (32 checks) and the domain harness (545) still pass; server action return shapes do not change.
- Screenshot sweep (the existing 74 page and viewport script) plus new captures of: a success toast, an error toast, three stacked toasts, the sign-in overlay, a route skeleton, and the progress bar. Check mobile (390 px) for overlap with the bag bar and cookie banner, and both themes for contrast.
- Slow-network run (Chrome throttling "Slow 3G") to see every loader and fail-state: sign in, place order, contact form.
- Accessibility: one live region per type, toasts reachable and dismissible with the keyboard, focus is not stolen, `prefers-reduced-motion` removes the animation and shimmer.
- Run `figma make verify-deploy` and confirm no fixed page flipped to `ƒ (Dynamic)` (the flash cookie is read on the client for this reason).
- On the live preview: sign up, sign in, sign out, place a test order, send the contact form, and confirm each toast and loader once with real Firebase.

## 7. Risks and decisions

| Item | Note |
| --- | --- |
| Flash cookie and static pages | Must be read client-side only (section 3.3). |
| Overlay never clearing | Always has a timeout fallback and clears on any thrown error. |
| Double messages | Where a form already shows an inline error, keep it and toast too; do not remove the inline text (accessibility, and users who miss a toast). |
| Next 16 differences | Phase 0 confirms the `loading.tsx` and link-status APIs before building. |
| Files outside scope | Nothing under `src/app/(payload)`, `.figma` or `next.config.ts` is touched. |
| Dev banner and `/dev/*` mock pages | Left as they are; they only exist in mock mode. |

**Decisions for you**
1. Build on the admin toast (recommended) or add `sonner`?
2. Toast position: bottom centre on desktop, above the bag bar on mobile (recommended), or top right?
3. Should the sign-in, sign-up and sign-out overlay be a full-screen dim, or a smaller centred spinner card? (Recommended: small centred card on a light dim, so the page behind stays visible.)
4. Include "Undo" on removals from the bag and wishlist (recommended), or keep it to plain confirmations?
5. Okay to touch the admin screens in phase 7, or keep admin as it is and only change the storefront?

## 8. Effort

Roughly 1 shared foundation phase, 4 parallel storefront phases, 1 loaders phase and 1 admin audit. With agents working in parallel on phases 2 to 6 after the foundation is in, this is about one working session of build time, plus one for verification and fixes.
