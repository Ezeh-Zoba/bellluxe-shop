'use server'

// Storefront sign-in / sign-up / password-reset / sign-out actions.
// They only talk to the Auth + Db service interfaces (mock today, Firebase later) and the referral domain
// function, so flipping AUTH_MODE=live needs no change here (except the Google popup, see GoogleButton).
import { redirect } from 'next/navigation'
import { BOT_BLOCKED_MESSAGE, isBlockedBot } from '@/lib/domain/bot'
import { defer } from '@/lib/domain/defer'
import { applyReferralOnSignup } from '@/lib/domain/referrals'
import { trySendEmail } from '@/lib/emails/send'
import { getAuth, getDb } from '@/lib/services'
import type { Auth, Db } from '@/lib/services'
import { passwordProblem } from '@/lib/password-policy'
import type { User } from '@/lib/types'
import type { FormState } from '../_lib/form-state'
import { safeNext } from '../_lib/safe-next'
import { field, isEmail, secret } from '../_lib/validate'
import { limitActionByIp } from '../_lib/action-rate-limit'

const NEW_ACCOUNT_WINDOW_MS = 5 * 60 * 1000

async function findReferrer(db: Db, code: string): Promise<User | null> {
  return (await db.getUserByReferralCode(code)) ?? (await db.getUserByReferralCode(code.toUpperCase()))
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (await isBlockedBot()) return { error: BOT_BLOCKED_MESSAGE } // Vercel BotID: only when it positively says bot
  const email = field(formData, 'email', 254).toLowerCase()
  const password = secret(formData, 'password')
  const next = safeNext(formData.get('next'))

  const fieldErrors: Record<string, string> = {}
  if (!isEmail(email)) fieldErrors.email = 'Enter a valid email address.'
  if (!password) fieldErrors.password = 'Enter your password.'
  if (Object.keys(fieldErrors).length) return { fieldErrors, values: { email } }

  const tooMany = await limitActionByIp('login', 'LOGIN_RATE_LIMIT', 20, 15 * 60_000, { email })
  if (tooMany) return tooMany

  const result = await (await getAuth()).signIn({ email, password })
  if (!result.ok) return { error: result.error || 'We could not sign you in. Check your email and password.', values: { email } }
  redirect(next)
}

export async function signupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (await isBlockedBot()) return { error: BOT_BLOCKED_MESSAGE } // Vercel BotID: only when it positively says bot
  const name = field(formData, 'name', 80)
  const email = field(formData, 'email', 254).toLowerCase()
  const password = secret(formData, 'password')
  const ref = field(formData, 'ref', 64)
  const next = safeNext(formData.get('next'))
  const values = { name, email, ref }

  const fieldErrors: Record<string, string> = {}
  if (name.length < 2) fieldErrors.name = 'Enter your full name.'
  if (!isEmail(email)) fieldErrors.email = 'Enter a valid email address.'
  const weak = passwordProblem(password)
  if (weak) fieldErrors.password = weak

  const tooMany = await limitActionByIp('signup', 'SIGNUP_RATE_LIMIT', 10, 60 * 60_000, values)
  if (tooMany) return tooMany

  const db = await getDb()
  const taken = fieldErrors.email ? null : await db.getUserByEmail(email)
  if (taken) fieldErrors.email = taken.provider === 'google'
    ? 'An account with this email already exists through Google. Choose "Continue with Google" to sign in.'
    : 'An account with this email already exists. Try signing in instead.'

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
    const fresh = (await db.getUser(user.id)) ?? user // the referral step may have saved the user
    await sendWelcomeOnce(db, fresh)
    try {
      await auth.sendVerificationEmail() // after the welcome save, so it reads the latest user document
    } catch (err) {
      console.error('[signup] verification email failed', err) // never blocks signup; the account page offers Resend
    }
  }
  redirect(next)
}

/** Sends the welcome email once per account (marked on the user, so a repeat sign-in never sends it again). */
async function sendWelcomeOnce(db: Db, user: User) {
  if (user.welcomeSentAt || !user.email) return
  try {
    await db.saveUser({ ...user, welcomeSentAt: new Date().toISOString() })
    defer(`welcome:${user.id}`, () => trySendEmail('welcome', user.email, { name: user.name }))
  } catch (err) {
    console.error('[welcome] could not send the welcome email', err) // never block a new customer from getting in
  }
}

/** Credits the referrer when somebody arrives through a referral link and signs up with Google. */
async function applyReferralForNewGoogleUser(auth: Auth, ref: string) {
  try {
    const session = await auth.getSession()
    if (!session) return
    const db = await getDb()
    const user = await db.getUser(session.userId)
    if (!user || Date.now() - Date.parse(user.createdAt) > NEW_ACCOUNT_WINDOW_MS) return // an existing account signing in again
    if (ref && !user.referredBy) {
      const referrer = await findReferrer(db, ref)
      if (referrer && referrer.id !== user.id) await applyReferralOnSignup(user, referrer.referralCode)
    }
    await sendWelcomeOnce(db, (await db.getUser(user.id)) ?? user)
  } catch (err) {
    console.error('[google] new-account steps failed', err)
  }
}

export async function googleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (await isBlockedBot()) return { error: BOT_BLOCKED_MESSAGE } // Vercel BotID: only when it positively says bot
  const next = safeNext(formData.get('next'))
  const ref = field(formData, 'ref', 64)
  // With Firebase configured the client sends the Firebase ID token here (see GoogleButton in auth-forms.tsx) and the
  // adapter verifies it server-side. In mock mode it is empty and Auth.signInWithGoogle() signs in a fake Google account.
  const idToken = secret(formData, 'idToken', 4096)
  // Mock mode only (the live adapter ignores it): lets the tests choose which fake Google account signs in.
  const mockEmail = idToken ? '' : field(formData, 'mockEmail', 254).toLowerCase()

  const auth = await getAuth()
  const result = await auth.signInWithGoogle(idToken ? { idToken } : mockEmail ? { email: mockEmail } : undefined)
  if (!result.ok) return { error: result.error || 'Google sign-in did not complete. Please try again.' }
  await applyReferralForNewGoogleUser(auth, ref)
  redirect(next)
}

export async function forgotAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (await isBlockedBot()) return { error: BOT_BLOCKED_MESSAGE } // Vercel BotID: only when it positively says bot
  const email = field(formData, 'email', 254).toLowerCase()
  if (!isEmail(email)) return { fieldErrors: { email: 'Enter a valid email address.' }, values: { email } }
  const tooMany = await limitActionByIp('forgot', 'FORGOT_RATE_LIMIT', 5, 60 * 60_000, { email })
  if (tooMany) return tooMany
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
