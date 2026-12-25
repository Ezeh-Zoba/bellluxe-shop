'use client'

// Sign-in, sign-up and password-reset forms. All validation is done by the server actions in
// _actions/auth.ts and shown inline; these components only render state and keep inputs after an error.
import Link from 'next/link'
import { useActionState, useEffect, useRef, useState, useTransition, type FormEvent } from 'react'
import { FormNotice, PasswordField, TextField, useFocusFirstInvalid } from '@/components/form-fields'
import { hideOverlay, showOverlay } from '@/components/auth-overlay'
import { money } from '@/components/money'
import { SubmitButton } from '@/components/spinner'
import { useToast } from '@/components/toast'
import { outline, plain, primary } from '@/components/ui'
import { useFormToast } from '@/components/use-submit'
import { invalidateSession } from '@/components/use-session'
import { PASSWORD_HINT } from '@/lib/password-policy'
import { firebaseClientConfigured, getGoogleIdToken, preloadGoogleSignIn } from '@/lib/firebase-client'
import { forgotAction, googleAction, loginAction, signupAction } from './_actions/auth'

const DEMO_EMAIL = 'customer@belluxe.test'
const DEMO_PASSWORD = 'customer1234'

/** `?a=1&b=2` from the defined values only. */
function query(params: Record<string, string | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
  const s = q.toString()
  return s ? `?${s}` : ''
}
const keepNext = (next: string) => (next === '/account' ? undefined : next)

// These three actions end in a server-side redirect, so a normal toast would die with the old page. The success text is
// therefore queued in the same short-lived cookie that `flash()` (components/toast.tsx) uses, but WITHOUT the event that
// shows it at once: the toast provider shows it when the new path is on screen. A failure result removes it again, so a
// wrong password never leaves a "Signed in" message waiting for the next page. Text only, never personal data.
const FLASH_COOKIE = 'belluxe-flash'
function armFlash(text: string) {
  try { document.cookie = `${FLASH_COOKIE}=${encodeURIComponent(JSON.stringify({ t: text, k: 'ok' }))}; Max-Age=60; Path=/; SameSite=Lax` } catch { /* cookies blocked: no toast */ }
}
function disarmFlash() {
  try { document.cookie = `${FLASH_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax` } catch { /* nothing to remove */ }
}

/** Starts the full-page overlay and queues the success toast for the page the redirect lands on. */
function beginAuth(overlay: string, success: string) {
  invalidateSession()
  armFlash(success)
  showOverlay(overlay)
}

/**
 * Undoes `beginAuth` on every way an auth form can fail:
 * - the action returned a result (wrong password, field errors, Google rejected): it only returns when it did not redirect;
 * - the action stopped without a result or a page change (it threw, or the network dropped): checked 1.5 s after
 *   `pending` ends, by comparing the path, so a slow successful redirect is never cut short.
 */
function useAuthSettle(state: unknown, pending: boolean) {
  const was = useRef(false)
  useEffect(() => {
    if (state) { hideOverlay(); disarmFlash() }
  }, [state])
  useEffect(() => {
    if (pending) { was.current = true; return }
    if (!was.current) return
    was.current = false
    const path = window.location.pathname
    setTimeout(() => {
      if (window.location.pathname === path) { hideOverlay(); disarmFlash() }
    }, 1500)
  }, [pending])
}

function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
    <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.27-2.09 3.57-5.17 3.57-8.81Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24Z" />
    <path fill="#FBBC05" d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56v-3.1H1.27a12 12 0 0 0 0 10.76l4-3.1Z" />
    <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.43-3.43C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.27 6.62l4 3.1C6.22 6.88 8.87 4.77 12 4.77Z" />
  </svg>
}

function Divider() {
  return <div className="flex items-center gap-3 text-xs text-muted" aria-hidden="true"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
}

/**
 * "Continue with Google".
 * Firebase configured (NEXT_PUBLIC_FIREBASE_API_KEY set): the Firebase web SDK opens the Google popup, and the
 * resulting ID token is posted to googleAction, which has Auth.signInWithGoogle({ idToken }) verify it server-side
 * before the session cookie is set.
 * Not configured: the form submits straight to googleAction, which signs in a fake Google account (mock mode).
 */
function GoogleButton({ next, refCode, label = 'Continue with Google' }: { next: string; refCode?: string; label?: string }) {
  const [state, action, pending] = useActionState(googleAction, null)
  const [popup, setPopup] = useState(false)
  const [popupError, setPopupError] = useState('')
  const [, startTransition] = useTransition()
  const toast = useToast()
  useFormToast(state)
  useAuthSettle(state, pending)

  useEffect(() => { preloadGoogleSignIn() }, []) // so the popup can open straight from the click (see firebase-client.ts)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    if (!firebaseClientConfigured) { beginAuth('Connecting to Google…', 'Signed in with Google.'); return } // mock flow: let the form action run
    e.preventDefault()
    if (popup || pending) return
    const form = e.currentTarget
    // Start the popup first, in the same breath as the click; only then update the screen.
    const attempt = getGoogleIdToken()
    setPopupError('')
    setPopup(true)
    showOverlay('Connecting to Google…')
    const result = await attempt
    setPopup(false)
    if (!result.ok) {
      hideOverlay()
      if (result.cancelled) toast.info('Google sign-in was cancelled.')
      else { setPopupError(result.error); toast.error(result.error) }
      return
    }
    const data = new FormData(form)
    data.set('idToken', result.idToken)
    beginAuth('Connecting to Google…', 'Signed in with Google.') // also restarts the overlay timer: the popup may have been open a while
    startTransition(() => action(data))
  }

  const error = popupError || state?.error
  const busy = popup || pending
  return <form action={action} onSubmit={onSubmit} className="grid gap-2">
    <input type="hidden" name="next" value={next} />
    <input type="hidden" name="ref" value={refCode ?? ''} />
    <input type="hidden" name="idToken" value="" />
    {error && <FormNotice kind="error">{error}</FormNotice>}
    <SubmitButton pending={busy} pendingLabel="Connecting…" className={`${outline} w-full`}><GoogleMark />{label}</SubmitButton>
  </form>
}

export function LoginForm({ next, stale, demo }: { next: string; stale?: boolean; demo?: boolean }) {
  const [state, action, pending] = useActionState(loginAction, null)
  const form = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(form, state?.fieldErrors)
  useFormToast(state)
  useAuthSettle(state, pending)
  const fillDemo = () => {
    const f = form.current
    if (!f) return
    ;(f.elements.namedItem('email') as HTMLInputElement).value = DEMO_EMAIL
    ;(f.elements.namedItem('password') as HTMLInputElement).value = DEMO_PASSWORD
  }
  return <>
    {stale && <FormNotice kind="info">Your session ended. Please sign in again.</FormNotice>}
    <form ref={form} action={action} onSubmit={() => beginAuth('Signing you in…', 'Signed in. Welcome back.')} noValidate className="grid gap-4">
      <input type="hidden" name="next" value={next} />
      {state?.error && <FormNotice kind="error">{state.error}</FormNotice>}
      <TextField name="email" label="Email" type="email" autoComplete="email" inputMode="email" defaultValue={state?.values?.email} error={state?.fieldErrors?.email} />
      <PasswordField name="password" label="Password" autoComplete="current-password" error={state?.fieldErrors?.password} />
      <div className="-mt-1 flex justify-end"><Link href="/forgot-password" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Forgot password?</Link></div>
      <SubmitButton pending={pending} pendingLabel="Signing in…" className={primary}>Sign in</SubmitButton>
    </form>
    <Divider />
    <GoogleButton next={next} />
    <p className="text-sm text-muted">New to Belluxe? <Link href={`/signup${query({ next: keepNext(next) })}`} className="inline-flex min-h-11 items-center underline underline-offset-4">Create an account</Link></p>
    {demo && <div className="rounded-xl border border-dashed border-line bg-panel p-4 text-sm text-muted" style={plain}>
      <p className="text-ink">Dev mode: demo customer</p>
      <p className="mt-1 break-all">{DEMO_EMAIL} / {DEMO_PASSWORD}</p>
      <button type="button" onClick={fillDemo} className="mt-1 inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink">Fill in the form</button>
    </div>}
  </>
}

export function SignupForm({ next, refFromUrl, reward }: { next: string; refFromUrl: string; reward: number }) {
  const [state, action, pending] = useActionState(signupAction, null)
  const form = useRef<HTMLFormElement>(null)
  const [ref, setRef] = useState(refFromUrl)
  // A referral link opened earlier in this browser (captured by the header) still counts.
  useEffect(() => {
    if (refFromUrl) return
    try {
      const saved = localStorage.getItem('belluxe-ref')
      if (saved) setRef(saved)
    } catch { /* storage unavailable */ }
  }, [refFromUrl])
  useFocusFirstInvalid(form, state?.fieldErrors)
  useFormToast(state)
  useAuthSettle(state, pending)
  const toast = useToast()
  // An existing email is a whole-action failure rather than a typo, so it also gets a toast (the inline message stays).
  useEffect(() => {
    if (/already exists/i.test(state?.fieldErrors?.email ?? '')) toast.error('That email already has an account. Try signing in.')
  }, [state]) // eslint-disable-line react-hooks/exhaustive-deps -- once per result
  const referred = ref.trim().length > 0 && !state?.fieldErrors?.ref
  return <>
    <form ref={form} action={action} onSubmit={() => beginAuth('Creating your account…', 'Account created. Welcome to Belluxe Studios.')} noValidate className="grid gap-4">
      <input type="hidden" name="next" value={next} />
      {state?.error && <FormNotice kind="error">{state.error}</FormNotice>}
      <TextField name="name" label="Full name" autoComplete="name" defaultValue={state?.values?.name} error={state?.fieldErrors?.name} />
      <TextField name="email" label="Email" type="email" autoComplete="email" inputMode="email" defaultValue={state?.values?.email} error={state?.fieldErrors?.email} />
      <PasswordField name="password" label="Password" autoComplete="new-password" hint={PASSWORD_HINT} error={state?.fieldErrors?.password} />
      {referred && <FormNotice kind="success">Referred by a friend. {reward > 0 ? `You will both earn ${money(reward)} credit after your first paid order.` : 'You will both earn a reward after your first paid order.'}</FormNotice>}
      <TextField name="ref" label="Referral code" optional autoComplete="off" value={ref} onChange={e => setRef(e.target.value)} error={state?.fieldErrors?.ref} />
      <SubmitButton pending={pending} pendingLabel="Creating account…" className={primary}>Create account</SubmitButton>
      <p className="text-xs leading-relaxed text-muted">We use your details to process orders and send order updates. Marketing emails are opt-in.</p>
        <p className="text-xs leading-relaxed text-muted">By creating an account you agree to our <Link href="/terms" className="underline underline-offset-4">Terms</Link> and <Link href="/privacy" className="underline underline-offset-4">Privacy Policy</Link>.</p>
    </form>
    <Divider />
    <GoogleButton next={next} refCode={ref.trim()} label="Sign up with Google" />
    <p className="text-sm text-muted">Already have an account? <Link href={`/login${query({ next: keepNext(next) })}`} className="underline underline-offset-4">Sign in</Link></p>
  </>
}

export function ForgotForm({ devMail }: { devMail?: boolean }) {
  const [state, action, pending] = useActionState(forgotAction, null)
  const [again, setAgain] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(form, state?.fieldErrors)
  const toast = useToast()
  useFormToast(state)
  useEffect(() => {
    if (state?.sent) toast.success('If that email has an account, a reset link is on its way.')
  }, [state]) // eslint-disable-line react-hooks/exhaustive-deps -- once per result

  if (state?.sent && !again) {
    return <div className="grid gap-4">
      <h2 className="font-editorial text-2xl">Check your inbox</h2>
      <FormNotice kind="success">If an account exists for {state.values?.email}, we have sent a link to reset the password. It can take a few minutes, so check spam or promotions too.</FormNotice>
      {devMail && <p className="text-sm text-muted" style={plain}>Dev mode: mail is mocked. Read the message in the <Link href="/dev/outbox" className="underline underline-offset-4">dev outbox</Link>.</p>}
      <Link href="/login" className={primary}>Back to sign in</Link>
      <button type="button" onClick={() => setAgain(true)} className="min-h-11 text-sm underline underline-offset-4">Use a different email</button>
    </div>
  }
  return <form ref={form} action={action} onSubmit={() => setAgain(false)} noValidate className="grid gap-4">
    <p className="text-sm text-muted">Enter the email you signed up with and we will send you a link to choose a new password.</p>
    <TextField name="email" label="Email" type="email" autoComplete="email" inputMode="email" defaultValue={state?.values?.email} error={state?.fieldErrors?.email} />
    <SubmitButton pending={pending} pendingLabel="Sending…" className={primary}>Send reset link</SubmitButton>
    <Link href="/login" className="text-sm underline underline-offset-4">Back to sign in</Link>
  </form>
}
