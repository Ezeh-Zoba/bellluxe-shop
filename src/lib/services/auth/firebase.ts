// LIVE Auth adapter: Firebase Authentication (Google + email/password). SKELETON: written
// and type-checked, but NOT connected and never run against a real project.
//
// Every code path that needs the Admin SDK goes through adminAuth() in ../db/firebase-admin,
// which throws `Firebase not connected: ...` until firebase-admin is installed and wired up.
// The checklist for that is at the top of ../db/firebase-admin.ts.
//
// How sign-in works (matches IMPLEMENTATION-PLAN.md section 4)
// ----------------------------------------------------------------------------
//  Google:     the login page uses the browser SDK (`firebase`): signInWithPopup(GoogleAuthProvider)
//              -> user.getIdToken() -> server action -> signInWithGoogle({ idToken }) below.
//              The server verifies the token, creates the `users/{uid}` document on first sign-in
//              and swaps the token for a Firebase SESSION COOKIE stored in `bl_session`.
//  Email:      signIn() exchanges email + password for an ID token with Firebase's REST endpoint
//              (needs only the public Web API key), then creates the same session cookie.
//              signUp() creates the user with the Admin SDK first.
//  Session:    getSession() verifies the cookie on every request (local certificate check, no
//              network call). requireAdmin() also checks the token has not been revoked.
//  Roles:      the custom claim `role: 'admin'` marks staff; no claim means customer. Claims are
//              baked into the token at sign-in, so a role change applies at the user's next
//              sign-in (or call revokeRefreshTokens(uid) to force it).
//
// TODO(go-live) once connected, check these by hand, they are the parts most likely to need a tweak:
//   [ ] createSessionCookie needs an ID token issued in the last 5 minutes (fine for fresh sign-ins).
//   [ ] The Google sign-in server action must also call applyReferralOnSignup for brand-new users
//       (this adapter, like the mock, never calls domain code). See the note on signInWithGoogle
//       for how to tell that the account is new.
//   [ ] "One account per email" (Authentication -> Settings -> User account linking) keeps a Google
//       and a password sign-up with the same email from becoming two users. Leave it on.
//   [x] Email verification: DONE, not required. The signup action calls sendVerificationEmail() (the `verify`
//       email through the Mail service, link from generateEmailVerificationLink(), 60 s resend cooldown kept in
//       users/{uid}.verificationSentAt). Unverified customers can still sign in and check out; the account page shows
//       a notice with a Resend button. Firebase's hosted action page marks the user verified; syncEmailVerified()
//       copies that into the user document when the account page renders. Check by hand once live:
//   [ ] The verification email arrives from the Mailtrap sender, the link marks the account verified, and
//       "Continue" returns to /account with the notice gone. Authentication -> Settings -> Authorized domains must
//       list the production domain, or Firebase refuses the `continue` URL.
import { cookies } from 'next/headers'
import type { Auth } from '../contracts'
import { passwordProblem } from '../../password-policy'
import type { Session, User } from '../../types'
import { getDb, getMail } from '../index'
import { FirebaseNotConnectedError, adminAuth, notConnected, type DecodedClaims } from '../db/firebase-admin'
import {
  GOOGLE_ONLY_LOGIN, SESSION_COOKIE, SESSION_MAX_AGE, makeReferralCode, normalizeEmail, passwordResetEmail,
  requestOrigin, requireSession, sessionCookieOptions, validateSignUp,
} from './shared'
import { MFA_COOKIE } from '../../domain/mfa-crypto' // a constant only: sign-out also drops the admin two-step proof
import { sendVerificationFor } from './verification'

type SignInResult = { ok: true } | { ok: false; error: string }
const BAD_LOGIN = 'Incorrect email or password.'

/** Email + password -> ID token, via the public REST endpoint. Returns null for any credential problem. */
async function passwordSignIn(email: string, password: string): Promise<string | null> {
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY
  if (!key) throw notConnected('set NEXT_PUBLIC_FIREBASE_API_KEY (Firebase console -> Project settings -> Your apps -> Web app)')
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  })
  // 400 with EMAIL_NOT_FOUND / INVALID_PASSWORD / INVALID_LOGIN_CREDENTIALS / USER_DISABLED / TOO_MANY_ATTEMPTS_TRY_LATER.
  // Do not tell the shopper which one it was.
  if (!res.ok) return null
  const body = (await res.json().catch(() => null)) as { idToken?: string } | null
  return body?.idToken ?? null
}

/** Swaps a fresh ID token for a long-lived session cookie and stores it in bl_session. */
async function startSession(idToken: string) {
  const cookie = await (await adminAuth()).createSessionCookie(idToken, { expiresIn: SESSION_MAX_AGE * 1000 })
  const jar = await cookies()
  jar.set(SESSION_COOKIE, cookie, sessionCookieOptions())
}

async function readSession(checkRevoked: boolean): Promise<Session | null> {
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value
  if (!cookie) return null
  try {
    const claims = await (await adminAuth()).verifySessionCookie(cookie, checkRevoked)
    return { userId: claims.uid, email: claims.email ?? '', name: claims.name ?? '', role: claims.role === 'admin' ? 'admin' : 'customer' }
  } catch (err) {
    if (err instanceof FirebaseNotConnectedError) throw err // a setup problem, not a bad cookie
    return null // expired, revoked or tampered cookie
  }
}

async function uniqueReferralCode(name: string) {
  const db = await getDb()
  for (let i = 0; i < 10; i++) {
    const code = makeReferralCode(name)
    if (!(await db.getUserByReferralCode(code))) return code
  }
  return `${makeReferralCode(name)}${Math.floor(Math.random() * 10)}`
}

/** Only an https URL is kept, so a profile picture can never be a script or a plain-http image. */
const safePhoto = (url: unknown): string | undefined => (typeof url === 'string' && url.length <= 500 && /^https:\/\//i.test(url) ? url : undefined)

async function createUserDoc(input: { uid: string; email: string; name: string; provider: User['provider']; emailVerified: boolean; photoUrl?: string }): Promise<User> {
  return (await getDb()).saveUser({
    ...(input.photoUrl ? { photoUrl: input.photoUrl } : {}),
    id: input.uid,
    email: normalizeEmail(input.email),
    name: input.name.trim(),
    role: 'customer', // staff are promoted with the custom claim, not here
    provider: input.provider,
    emailVerified: input.emailVerified,
    referralCode: await uniqueReferralCode(input.name),
    firstOrderDiscountAvailable: false,
    rewardCredit: 0,
    addresses: [],
    createdAt: new Date().toISOString(),
  })
}

const firebaseAuth: Auth = {
  getSession: () => readSession(false),
  requireUser: () => requireSession(() => readSession(false), 'user'),
  requireAdmin: () => requireSession(() => readSession(true), 'admin'), // admin pages also check revocation

  async signUp({ email, password, name }): Promise<SignInResult> {
    const invalid = validateSignUp({ email, password, name })
    if (invalid) return { ok: false, error: invalid }
    const e = normalizeEmail(email)

    let uid: string
    try {
      uid = (await (await adminAuth()).createUser({ email: e, password, displayName: name.trim() })).uid
    } catch (err) {
      if (err instanceof FirebaseNotConnectedError) throw err
      const code = (err as { code?: string }).code
      if (code === 'auth/email-already-exists') return { ok: false, error: 'An account with this email already exists. Try signing in.' }
      if (code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements') return { ok: false, error: passwordProblem(password) ?? 'Choose a stronger password.' }
      throw err
    }
    await createUserDoc({ uid, email: e, name, provider: 'password', emailVerified: false })

    const idToken = await passwordSignIn(e, password)
    if (!idToken) return { ok: false, error: 'Your account was created, but signing in failed. Please sign in.' }
    await startSession(idToken)
    return { ok: true }
  },

  async signIn({ email, password }): Promise<SignInResult> {
    const e = normalizeEmail(email)
    const idToken = await passwordSignIn(e, password ?? '')
    if (!idToken) {
      // An account that only has Google gets a pointer to Google instead of a puzzling "incorrect password".
      const doc = await (await getDb()).getUserByEmail(e)
      return { ok: false, error: doc?.provider === 'google' ? GOOGLE_ONLY_LOGIN : BAD_LOGIN }
    }
    await startSession(idToken)
    return { ok: true }
  },

  /**
   * `idToken` comes from the browser SDK after the Google popup. A brand-new account gets its
   * `users/{uid}` document here. The Auth interface only returns ok/error, so if the signup flow
   * needs to know the account is new (for applyReferralOnSignup) compare `getUser(uid)` before and
   * after, or extend the interface with `created?: boolean` (additive).
   */
  async signInWithGoogle(input): Promise<SignInResult> {
    if (!input?.idToken) return { ok: false, error: 'Google sign-in did not return a token. Please try again.' }
    const auth = await adminAuth()
    let claims: DecodedClaims
    try {
      claims = await auth.verifyIdToken(input.idToken, true)
    } catch (err) {
      if (err instanceof FirebaseNotConnectedError) throw err
      return { ok: false, error: 'Google sign-in could not be verified. Please try again.' }
    }
    const db = await getDb()
    const photoUrl = safePhoto(claims.picture)
    const existing = await db.getUser(claims.uid)
    if (!existing) {
      await createUserDoc({
        uid: claims.uid, email: claims.email ?? '', name: claims.name || (claims.email ?? 'Customer').split('@')[0],
        provider: 'google', emailVerified: claims.email_verified ?? true, photoUrl,
      })
    } else {
      const changes: Partial<User> = {}
      if (photoUrl && existing.photoUrl !== photoUrl) changes.photoUrl = photoUrl // keep the header avatar current if they changed their Google picture
      if (existing.provider === 'password') {
        // Same email as an email + password account. With "One account per email address" on, Firebase signed this Google login into
        // that account (same uid) and, when the password account's email was unverified, removed its password sign-in method.
        // Ask Firebase what is left and mirror it, so the stored record and the sign-in screens tell the truth.
        const fb = await auth.getUser(claims.uid)
        if (fb.providerData && !fb.providerData.some(p => p.providerId === 'password')) changes.provider = 'google'
        if (fb.emailVerified && !existing.emailVerified) changes.emailVerified = true
      }
      if (Object.keys(changes).length) await db.saveUser({ ...existing, ...changes })
    }
    await startSession(input.idToken)
    return { ok: true }
  },

  async signOut() {
    const jar = await cookies()
    jar.delete(SESSION_COOKIE)
    jar.delete(MFA_COOKIE)
    // Optional "sign out everywhere": verify the cookie first, then
    //   await (await adminAuth()).revokeRefreshTokens(claims.uid)
  },

  /** Always resolves without saying whether the email exists. Sends our own branded email through the Mail service. */
  async requestPasswordReset(email) {
    const e = normalizeEmail(email)
    try {
      const link = await (await adminAuth()).generatePasswordResetLink(e, { url: `${await requestOrigin()}/login` })
      const user = await (await getDb()).getUserByEmail(e)
      const mail = passwordResetEmail({ name: user?.name, link })
      await (await getMail()).send({ to: e, subject: mail.subject, html: mail.html, text: mail.text, kind: 'password-reset' })
    } catch (err) {
      if (err instanceof FirebaseNotConnectedError) throw err
      // auth/user-not-found and similar: say nothing, so the form cannot be used to probe for accounts.
      // Mail failures are also swallowed here on purpose; log them where you collect errors.
    }
  },

  /** Firebase's hosted action page marks the account verified when the link is opened, then offers "Continue" to /account. */
  async sendVerificationEmail() {
    const origin = await requestOrigin()
    return sendVerificationFor(await readSession(false), async user =>
      (await adminAuth()).generateEmailVerificationLink(user.email, { url: `${origin}/account` }))
  },

  /** Firebase owns the truth; our document is updated the first time we see that it changed. Cheap: only asks while the document says "not verified". */
  async syncEmailVerified() {
    const session = await readSession(false)
    if (!session) return false
    const db = await getDb()
    const user = await db.getUser(session.userId)
    if (!user) return false
    if (user.emailVerified) return true
    try {
      if (!(await (await adminAuth()).getUser(user.id)).emailVerified) return false
    } catch (err) {
      if (err instanceof FirebaseNotConnectedError) throw err
      console.error('[verify-email] could not read the Firebase user', err)
      return false // show the notice rather than break the page
    }
    await db.saveUser({ ...user, emailVerified: true })
    return true
  },
}

export default firebaseAuth
