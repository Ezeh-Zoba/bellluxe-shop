// Completes the admin two-step sign-in screen for the e2e specs, so every spec that signs in as the mock admin keeps working.
// It uses the real UI and the real codes: no bypass exists in the app. Handles both states of the mock admin:
//   not enrolled yet -> enrols (reads the secret key the screen shows, enters the first code, saves the recovery codes),
//                       and remembers the secret in .data/e2e-admin-totp.json (git-ignored);
//   already enrolled -> computes the current code from that file, or else decrypts the secret stored on the mock user in
//                       .data/mock-db.json (works when the dev server uses the built-in dev SESSION_SECRET too).
// Specs run at the same time share one mock admin, and a code works once per 30 s step, so a refused "already used" code
// is retried with the next step's code, then after a short wait.
import fs from 'node:fs'
import path from 'node:path'
import { expect, type Page } from '@playwright/test'
import { decryptText } from '../src/lib/domain/mfa-crypto'
import { totpCodeAtStep, totpStep } from '../src/lib/domain/totp'

const SECRET_FILE = path.join(process.cwd(), '.data', 'e2e-admin-totp.json')
const DB_FILE = path.join(process.cwd(), '.data', 'mock-db.json')

function rememberedSecret(email: string): string | null {
  try {
    const saved = JSON.parse(fs.readFileSync(SECRET_FILE, 'utf8')) as { email?: string; secret?: string }
    if (saved.secret && saved.email === email) return saved.secret
  } catch { /* no file yet */ }
  try {
    const db = (JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as { state?: { users?: { email: string; totpSecret?: string }[] } }).state ?? {}
    const enc = db.users?.find(u => u.email === email)?.totpSecret
    if (enc) return decryptText(enc)
  } catch { /* unreadable: the caller explains */ }
  return null
}

function remember(email: string, secret: string, recovery: string[] = []) {
  fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true })
  fs.writeFileSync(SECRET_FILE, JSON.stringify({ email, secret, recovery }))
}

/** Takes one unused recovery code from the remembered list (they work once), or null. */
export function takeRecoveryCode(email: string): string | null {
  try {
    const saved = JSON.parse(fs.readFileSync(SECRET_FILE, 'utf8')) as { email?: string; secret?: string; recovery?: string[] }
    if (saved.email !== email || !saved.secret || !saved.recovery?.length) return null
    const [code, ...rest] = saved.recovery
    remember(email, saved.secret, rest)
    return code
  } catch { return null }
}

/** The current authenticator code for the mock admin, for specs that need to type one themselves. */
export function adminCode(email: string, offset = 0): string {
  const secret = rememberedSecret(email)
  if (!secret) throw new Error('Unknown admin two-step secret')
  return totpCodeAtStep(secret, totpStep() + offset)
}

type Screen = 'admin' | 'code' | 'intro' | 'scan' | 'saved'

async function screen(page: Page): Promise<Screen> {
  const until = Date.now() + 20_000
  while (Date.now() < until) {
    if (await page.locator('nav[aria-label="Admin"]').count()) return 'admin'
    if (await page.getByRole('heading', { name: 'Enter your 6-digit code' }).count()) return 'code'
    if (await page.getByRole('heading', { name: 'Set up two-step sign-in' }).count()) return 'intro'
    if (await page.getByRole('heading', { name: 'Scan with your app' }).count()) return 'scan'
    if (await page.getByRole('heading', { name: 'Save your recovery codes' }).count()) return 'saved'
    await page.waitForTimeout(150)
  }
  throw new Error('Neither the admin nor a two-step screen appeared after sign-in.')
}

const alertText = async (page: Page) => (await page.getByTestId('mfa-error').first().textContent({ timeout: 100 }).catch(() => '')) ?? ''

async function acknowledge(page: Page) {
  await page.getByRole('checkbox', { name: /saved these recovery codes/i }).check()
  await page.getByRole('button', { name: 'Continue to the admin' }).click()
  await expect(page.locator('nav[aria-label="Admin"]')).toBeAttached({ timeout: 30_000 }) // the page refreshes into the admin
}

async function enrol(page: Page, email: string, started: boolean) {
  if (!started) await page.getByRole('button', { name: 'Start set-up' }).click()
  const secret = ((await page.getByTestId('totp-secret').textContent()) ?? '').replace(/\s/g, '')
  await page.getByLabel('6-digit code').fill(totpCodeAtStep(secret, totpStep()))
  const answered = page.waitForResponse(r => r.request().method() === 'POST') // the server action; an old error message may still be on screen until it answers
  await page.getByRole('button', { name: 'Confirm and turn on' }).click()
  await answered
  const codes = page.getByTestId('recovery-codes')
  const shown = await codes.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true, () => false) // not shown: another run changed the state, the caller's loop looks again
  if (shown) {
    const recovery = (await codes.locator('li').allTextContents()).map(t => t.trim())
    remember(email, secret, recovery)
    await acknowledge(page)
  }
  // Otherwise another spec enrolled first (the screen turns into the code step) and the loop in completeAdminMfa carries on.
}

/** Mock-only dev route (src/app/(frontend)/dev/reset-admin-2fa): clears the mock admin's enrolment so the next pass enrols again. */
async function resetMockAdmin(page: Page) {
  const res = await page.request.post('/dev/reset-admin-2fa')
  if (!res.ok()) throw new Error(`Could not reset the mock admin's two-step sign-in (${res.status()}). Is the server running in mock mode?`)
  await page.goto('/admin')
}

/** After a code was submitted: 'admin' once the admin shows, else the error message once the form has settled (an old message can still be on screen while it works). */
async function outcome(page: Page): Promise<string> {
  const button = page.getByRole('button', { name: 'Continue', exact: true })
  const end = Date.now() + 20_000
  while (Date.now() < end) {
    if (await page.locator('nav[aria-label="Admin"]').count()) return 'admin'
    const busy = await button.getAttribute('aria-busy', { timeout: 500 }).catch(() => null)
    const text = (await alertText(page)).trim()
    if (busy !== 'true' && text) return text
    await page.waitForTimeout(150)
  }
  return ''
}

async function enterCode(page: Page, email: string) {
  const secret = rememberedSecret(email)
  if (!secret) {
    await page.waitForTimeout(2_000) // a run that just enrolled writes the secret file a moment after the screen changes
    if (rememberedSecret(email)) return
    return resetMockAdmin(page) // enrolled by someone else and the secret is not on disk: start over and enrol again
  }
  for (const offset of [0, 1]) { // a code is valid for the previous, current and next step; the same step cannot be used twice
    await page.getByLabel('6-digit code').fill(totpCodeAtStep(secret, totpStep() + offset))
    const answered = page.waitForResponse(r => r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await answered
    const text = await outcome(page)
    if (text === 'admin') return
    if (/locked|too many/i.test(text)) throw new Error(`Admin two-step sign-in is locked: ${text}`)
    if (/not right/i.test(text)) return resetMockAdmin(page) // the remembered secret is stale
    if (!/already used/i.test(text)) throw new Error(`Admin two-step code was refused: ${text}`)
  }
  await page.waitForTimeout(4_000) // another spec used this and the next step; wait for a newer one
}

/** Call right after the sign-in form was submitted (the page is on /admin). */
export async function completeAdminMfa(page: Page, email: string) {
  for (let i = 0; i < 25; i++) {
    const s = await screen(page)
    if (s === 'admin') return
    if (s === 'intro' || s === 'scan') await enrol(page, email, s === 'scan')
    else if (s === 'saved') await acknowledge(page)
    else await enterCode(page, email)
  }
  throw new Error('Could not complete the admin two-step sign-in.')
}
