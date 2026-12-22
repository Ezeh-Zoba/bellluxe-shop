'use server'

// Storefront sign-in / sign-up / password-reset / sign-out actions.
// They only talk to the Auth + Db service interfaces (mock today, Firebase later) and the referral domain
// function, so flipping AUTH_MODE=live needs no change here (except the Google popup, see GoogleButton).
import { redirect } from 'next/navigation'
import { applyReferralOnSignup } from '@/lib/domain/referrals'
import { getAuth, getDb } from '@/lib/services'
import type { Auth, Db } from '@/lib/services'
import type { User } from '@/lib/types'
import type { FormState } from '../_lib/form-state'
import { safeNext } from '../_lib/safe-next'
import { field, isEmail, secret } from '../_lib/validate'

const NEW_ACCOUNT_WINDOW_MS = 5 * 60 * 1000

async function findReferrer(db: Db, code: string): Promise<User | null> {
  return (await db.getUserByReferralCode(code)) ?? (await db.getUserByReferralCode(code.toUpperCase()))
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, 'email', 254).toLowerCase()
  const password = secret(formData, 'password')
  const next = safeNext(formData.get('next'))

  const fieldErrors: Record<string, string> = {}
  if (!isEmail(email)) fieldErrors.email = 'Enter a valid email address.'
  if (!password) fieldErrors.password = 'Enter your password.'
  if (Object.keys(fieldErrors).length) return { fieldErrors, values: { email } }

  const result = await (await getAuth()).signIn({ email, password })
  if (!result.ok) return { error: result.error || 'We could not sign you in. Check your email and password.', values: { email } }
  redirect(next)
}

export async function signupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = field(formData, 'name', 80)
  const email = field(formData, 'email', 254).toLowerCase()
  const password = secret(formData, 'password')
  const ref = field(formData, 'ref', 64)
  const next = safeNext(formData.get('next'))
  const values = { name, email, ref }

  const fieldErrors: Record<string, string> = {}
  if (name.length < 2) fieldErrors.name = 'Enter your full name.'
  if (!isEmail(email)) fieldErrors.email = 'Enter a valid email address.'
  if (password.length < 8) fieldErrors.password = 'Use at least 8 characters.'
  else if (password.length > 128) fieldErrors.password = 'Use 128 characters or fewer.'

  const db = await getDb()
  if (!fieldErrors.email && (await db.getUserByEmail(email))) fieldErrors.email = 'An account with this email already exists. Try signing in instead.'

  // A referral code is optional, but if one is given it has to belong to somebody (and not to you).
  let referralCode = ''
  if (ref) {
    const referrer = await findReferrer(db, ref)
    if (!referrer) fieldErrors.ref = 'We did not recognise that referral code. Check it, or clear the field to continue.'
    else if (referrer.email.toLowerCase() === email) fieldErrors.ref = 'You cannot use your own referral code.'
    else referralCode = referrer.referralCode
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors, values }

  const auth = await getAuth()
  const created = await auth.signUp({ email, password, name, referralCode: referralCode || undefined })
  if (!created.ok) {
    return /exist|already|in use/i.test(created.error) ? { fieldErrors: { email: created.error }, values } : { error: created.error, values }
  }

  // Some adapters sign the new customer in as part of sign-up; make sure there is a session either way.
  if (!(await auth.getSession())) {
    const signedIn = await auth.signIn({ email, password })
    if (!signedIn.ok) redirect(`/login?next=${encodeURIComponent(next)}`)
  }

  const user = await db.getUserByEmail(email)
  if (user) {
    try {
      await applyReferralOnSignup(user, referralCode || undefined)
    } catch (err) {
      // A referral hiccup must never block someone from getting into their new account.
      console.error('[signup] applyReferralOnSignup failed', err)
    }
  }
  redirect(next)
}

/** Credits the referrer when somebody arrives through a referral link and signs up with Google. */
async function applyReferralForNewGoogleUser(auth: Auth, ref: string) {
  if (!ref) return
  try {
    const session = await auth.getSession()
    if (!session) return
    const db = await getDb()
    const user = await db.getUser(session.userId)
    if (!user || user.referredBy || Date.now() - Date.parse(user.createdAt) > NEW_ACCOUNT_WINDOW_MS) return
    const referrer = await findReferrer(db, ref)
    if (!referrer || referrer.id === user.id) return
    await applyReferralOnSignup(user, referrer.referralCode)
  } catch (err) {
    console.error('[google] referral could not be applied', err)
  }
}

export async function googleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const next = safeNext(formData.get('next'))
  const ref = field(formData, 'ref', 64)
  // With Firebase configured the client sends the Firebase ID token here (see GoogleButton in auth-forms.tsx) and the
  // adapter verifies it server-side. In mock mode it is empty and Auth.signInWithGoogle() signs in a fake Google account.
  const idToken = secret(formData, 'idToken', 4096)

  const auth = await getAuth()
  const result = await auth.signInWithGoogle(idToken ? { idToken } : undefined)
  if (!result.ok) return { error: result.error || 'Google sign-in did not complete. Please try again.' }
  await applyReferralForNewGoogleUser(auth, ref)
  redirect(next)
}

export async function forgotAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, 'email', 254).toLowerCase()
  if (!isEmail(email)) return { fieldErrors: { email: 'Enter a valid email address.' }, values: { email } }
  try {
    await (await getAuth()).requestPasswordReset(email)
  } catch (err) {
    // Same answer whether or not the account exists (and whether or not mail worked), so nothing leaks.
    console.error('[forgot-password] reset request failed', err)
  }
  return { sent: true, values: { email } }
}

/** Form-friendly sign-out: clears the session and sends the visitor to the home page. */
export async function signOutAction(): Promise<void> {
  await (await getAuth()).signOut()
  redirect('/')
}

/**
 * Sign-out for client buttons (header, menu, account sidebar): no redirect, so the caller can
 * update the header in place and navigate itself. Returns a serializable result only.
 */
export async function signOutQuietAction(): Promise<{ ok: boolean }> {
  try {
    await (await getAuth()).signOut()
    return { ok: true }
  } catch (err) {
    console.error('[sign-out] failed', err)
    return { ok: false }
  }
}
