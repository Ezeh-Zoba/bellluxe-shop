// MOCK Auth adapter. Real-looking accounts without Firebase:
//   admin@belluxe.test    / admin1234     (role admin)
//   customer@belluxe.test / customer1234  (role customer)
// plus working email sign-up and a fake "Continue with Google" account.
//
// Session: cookie `bl_session` = base64url(JSON of Session) with an extra `sig` field (an HMAC
// of userId|email|role, keyed by SESSION_SECRET or a built-in dev key) so the cookie cannot be
// edited by hand to become admin. HttpOnly, path /. getSession() re-reads the user from the Db,
// so a deleted user or changed role takes effect immediately.
//
// Users live in the Db (so orders, referrals and the admin customer list see them). Password
// hashes (scrypt) live in a mock-only side map keyed by user id, persisted to .data/mock-auth.json
// in dev. This adapter never calls domain code: signUp only creates the user, and the signup
// server action is expected to call applyReferralOnSignup afterwards.
import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { cookies } from 'next/headers'
import type { Auth, Db } from '../contracts'
import { passwordProblem } from '../../password-policy'
import type { Session, User } from '../../types'
import { getDb, getMail } from '../index'
import { dataPath, persistEnabled } from '../db/persist'
import { MOCK_ACCOUNTS, seedUser } from '../db/seed'
import {
  GOOGLE_ONLY_LOGIN, SESSION_COOKIE, makeReferralCode, normalizeEmail, passwordResetEmail, requestOrigin,
  requireSession, sessionCookieOptions, validateSignUp,
} from './shared'
import { MFA_COOKIE } from '../../domain/mfa-crypto' // a constant only: sign-out also drops the admin two-step proof
import { sendVerificationFor } from './verification'
import { readVerifyToken, signVerifyToken } from './verify-token'

// ---------------------------------------------------------------------------
// Session cookie
// ---------------------------------------------------------------------------
const signKey = () => process.env.SESSION_SECRET || 'belluxe-mock-session-secret'
const signature = (s: Session) => createHmac('sha256', signKey()).update(`${s.userId}|${s.email}|${s.role}`).digest('base64url')

const encodeSession = (s: Session) => Buffer.from(JSON.stringify({ ...s, sig: signature(s) })).toString('base64url')

function decodeSession(raw: string | undefined): Session | null {
  if (!raw) return null
  try {
    const c = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<Session> & { sig?: string }
    if (!c.userId || !c.email || !c.name || (c.role !== 'admin' && c.role !== 'customer') || !c.sig) return null
    const session: Session = { userId: c.userId, email: c.email, name: c.name, role: c.role }
    const want = Buffer.from(signature(session))
    const got = Buffer.from(c.sig)
    return got.length === want.length && timingSafeEqual(got, want) ? session : null
  } catch {
    return null
  }
}

async function startSession(user: User) {
  const jar = await cookies()
  jar.set(SESSION_COOKIE, encodeSession({ userId: user.id, email: user.email, name: user.name, role: user.role }), sessionCookieOptions())
}

// ---------------------------------------------------------------------------
// Password side map (mock only)
// ---------------------------------------------------------------------------
const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>

async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('hex')}$${(await scrypt(password, salt, 32)).toString('hex')}`
}

async function checkPassword(password: string, stored: string) {
  const [alg, saltHex, keyHex] = stored.split('$')
  if (alg !== 'scrypt' || !saltHex || !keyHex) return false
  const expected = Buffer.from(keyHex, 'hex')
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

type Reset = { userId: string; expires: number }
type MockAuthState = { hashes: Map<string, string>; ready: Promise<void>; resets: Map<string, Reset> }
const g = globalThis as typeof globalThis & { __belluxeMockAuth?: MockAuthState }

const authFile = () => dataPath('mock-auth.json')

function savePasswords(hashes: Map<string, string>) {
  if (!persistEnabled()) return
  void (async () => {
    try {
      await fs.promises.mkdir(path.dirname(authFile()), { recursive: true })
      await fs.promises.writeFile(authFile(), JSON.stringify(Object.fromEntries(hashes), null, 2))
    } catch {
      // best effort: the mock still works from memory
    }
  })()
}

function createState(): MockAuthState {
  const hashes = new Map<string, string>()
  if (persistEnabled()) {
    try {
      for (const [id, h] of Object.entries(JSON.parse(fs.readFileSync(authFile(), 'utf8')) as Record<string, string>)) hashes.set(id, h)
    } catch {
      // no file yet
    }
  }
  const ready = (async () => {
    let added = false
    for (const a of MOCK_ACCOUNTS) {
      if (!hashes.has(a.id)) {
        hashes.set(a.id, await hashPassword(a.password))
        added = true
      }
    }
    if (added) savePasswords(hashes)
  })()
  return { hashes, ready, resets: new Map() }
}

async function authState(): Promise<MockAuthState> {
  const state = (g.__belluxeMockAuth ??= createState())
  await state.ready
  return state
}

async function setPassword(userId: string, password: string) {
  const { hashes } = await authState()
  hashes.set(userId, await hashPassword(password))
  savePasswords(hashes)
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
/** The two mock accounts always exist in the mock Db. When only auth is mocked (DATA_MODE=live) create them on first use. */
async function ensureMockAccount(db: Db, email: string): Promise<User | null> {
  const account = MOCK_ACCOUNTS.find(a => a.email === email)
  const user = account && seedUser(account.id)
  return user ? db.saveUser(user) : null
}

async function uniqueReferralCode(db: Db, name: string) {
  for (let i = 0; i < 10; i++) {
    const code = makeReferralCode(name)
    if (!(await db.getUserByReferralCode(code))) return code
  }
  return `${makeReferralCode(name)}${randomBytes(1).toString('hex').toUpperCase()}` // 10 collisions in a row: lengthen it
}

async function newCustomer(db: Db, input: { email: string; name: string; provider: User['provider'] }): Promise<User> {
  const user: User = {
    id: `u_${randomBytes(6).toString('hex')}`,
    email: normalizeEmail(input.email),
    name: input.name.trim(),
    role: 'customer',
    provider: input.provider,
    emailVerified: input.provider === 'google', // password sign-ups verify through the mock link in /dev/outbox
    referralCode: await uniqueReferralCode(db, input.name),
    firstOrderDiscountAvailable: false,
    rewardCredit: 0,
    addresses: [],
    createdAt: new Date().toISOString(),
  }
  return db.saveUser(user)
}

// ---------------------------------------------------------------------------
// The adapter
// ---------------------------------------------------------------------------
async function getSession(): Promise<Session | null> {
  const claim = decodeSession((await cookies()).get(SESSION_COOKIE)?.value)
  if (!claim) return null
  const user = await (await getDb()).getUser(claim.userId)
  return user ? { userId: user.id, email: user.email, name: user.name, role: user.role } : null
}

const BAD_LOGIN = 'Incorrect email or password.'

const mockAuth: Auth = {
  getSession,
  requireUser: () => requireSession(getSession, 'user'),
  requireAdmin: () => requireSession(getSession, 'admin'),

  async signUp({ email, password, name }) {
    const invalid = validateSignUp({ email, password, name })
    if (invalid) return { ok: false, error: invalid }
    const db = await getDb()
    if (await db.getUserByEmail(normalizeEmail(email))) return { ok: false, error: 'An account with this email already exists. Try signing in.' }
    const user = await newCustomer(db, { email, name, provider: 'password' })
    await setPassword(user.id, password)
    await startSession(user) // signed in straight after sign-up, like Firebase
    return { ok: true }
  },

  async signIn({ email, password }) {
    const db = await getDb()
    const e = normalizeEmail(email)
    const user = (await db.getUserByEmail(e)) ?? (await ensureMockAccount(db, e))
    if (!user) return { ok: false, error: BAD_LOGIN }
    const hash = (await authState()).hashes.get(user.id)
    if (!hash) {
      return { ok: false, error: user.provider === 'google' ? GOOGLE_ONLY_LOGIN : BAD_LOGIN }
    }
    if (!(await checkPassword(password ?? '', hash))) return { ok: false, error: BAD_LOGIN }
    await startSession(user)
    return { ok: true }
  },

  /** Mock: no token is checked. Signs in `email` (default google.shopper@belluxe.test), creating it on first use. */
  async signInWithGoogle(input) {
    const db = await getDb()
    const email = normalizeEmail(input?.email || 'google.shopper@belluxe.test')
    let user = await db.getUserByEmail(email)
    if (user && user.provider !== 'google' && !user.emailVerified) {
      // Same as Firebase with "One account per email address" on: Google signs in to the SAME account (same id, orders, addresses).
      // A password account whose email was never verified cannot be trusted to belong to the person who typed it, so Firebase
      // drops its password sign-in method and Google (which has verified the address) takes over. A verified password account
      // keeps both ways in.
      const { hashes } = await authState()
      hashes.delete(user.id)
      savePasswords(hashes)
      user = await db.saveUser({ ...user, provider: 'google', emailVerified: true })
    }
    user ??= await newCustomer(db, { email, name: input?.name || 'Google Shopper', provider: 'google' })
    await startSession(user)
    return { ok: true }
  },

  async signOut() {
    const jar = await cookies()
    jar.delete(SESSION_COOKIE)
    jar.delete(MFA_COOKIE)
  },

  /** Always resolves without saying whether the email exists. Mock: the reset link lands in /dev/outbox. */
  async requestPasswordReset(email) {
    const user = await (await getDb()).getUserByEmail(normalizeEmail(email))
    if (!user || user.provider !== 'password') return
    const state = await authState()
    const token = randomBytes(24).toString('base64url')
    state.resets.set(token, { userId: user.id, expires: Date.now() + 60 * 60 * 1000 })
    const link = `${await requestOrigin()}/dev/reset?token=${token}`
    const mail = passwordResetEmail({ name: user.name, link })
    await (await getMail()).send({ to: user.email, subject: mail.subject, html: mail.html, text: mail.text, kind: 'password-reset' })
  },

  /** Mock: the link goes to /dev/verify-email (a signed token) and lands in /dev/outbox. */
  async sendVerificationEmail() {
    return sendVerificationFor(await getSession(), async user =>
      `${await requestOrigin()}/dev/verify-email?token=${encodeURIComponent(signVerifyToken(signKey(), user.id, user.email))}`)
  },

  async syncEmailVerified() {
    const session = await getSession()
    return session ? !!(await (await getDb()).getUser(session.userId))?.emailVerified : false
  },
}

export default mockAuth

// ---------------------------------------------------------------------------
// Mock-only extras used by the /dev/reset page (the real reset page is Firebase's action link)
// ---------------------------------------------------------------------------
/** True while a reset token from /dev/outbox is still valid. */
export async function isMockResetTokenValid(token: string): Promise<boolean> {
  const r = (await authState()).resets.get(token)
  return !!r && r.expires > Date.now()
}

/** Marks the account in a /dev/verify-email token as verified (the mock twin of opening Firebase's link). Does not sign anyone in. */
export async function completeMockEmailVerification(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const who = readVerifyToken(signKey(), token)
  if (!who) return { ok: false, error: 'This verification link is invalid or has expired. Ask for a new one from your account.' }
  const db = await getDb()
  const user = await db.getUser(who.userId)
  if (!user || user.email !== who.email) return { ok: false, error: 'This verification link is no longer valid.' }
  if (!user.emailVerified) await db.saveUser({ ...user, emailVerified: true })
  return { ok: true }
}

/** Sets a new password from a reset token, then signs that user in. */
export async function completeMockPasswordReset(token: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const weak = passwordProblem(password)
  if (weak) return { ok: false, error: weak }
  const state = await authState()
  const r = state.resets.get(token)
  if (!r || r.expires <= Date.now()) return { ok: false, error: 'This reset link has expired. Request a new one.' }
  const user = await (await getDb()).getUser(r.userId)
  if (!user) return { ok: false, error: 'This reset link is no longer valid.' }
  state.resets.delete(token)
  await setPassword(user.id, password)
  await startSession(user)
  return { ok: true }
}
