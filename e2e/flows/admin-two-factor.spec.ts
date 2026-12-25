import { expect, test } from '@playwright/test'
import { completeAdminMfa, takeRecoveryCode } from '../admin-mfa'
import { ADMIN, quiet } from '../helpers'

// Admin two-step sign-in (authenticator-app code after the password). The mock admin may or may not be enrolled yet;
// completeAdminMfa() handles both. Only ONE wrong code is typed per run: five in ten minutes lock the shared admin out
// (the lockout itself is covered by tests/totp.test.ts).

async function passwordSignIn(page: import('@playwright/test').Page) {
  await page.goto('/login?next=%2Fadmin')
  await page.getByLabel('Email').fill(ADMIN.email)
  await page.getByRole('textbox', { name: 'Password' }).fill(ADMIN.password)
  await page.getByRole('button', { name: /sign in|log in/i }).first().click()
  await expect(page).toHaveURL(/\/admin/, { timeout: 30_000 })
}

const adminNav = (page: import('@playwright/test').Page) => page.locator('nav[aria-label="Admin"]')
const gate = (page: import('@playwright/test').Page) => page.getByRole('heading', { name: /enter your 6-digit code|set up two-step sign-in/i })

test('an admin with only a password sees the code screen, not the admin; the proof cookie opens it; sign-out closes it again', async ({ page, context }) => {
  test.setTimeout(150_000)
  await quiet(page)
  await passwordSignIn(page)
  await completeAdminMfa(page, ADMIN.email) // makes sure the account is enrolled first

  // New browser session: password only.
  await context.clearCookies()
  await passwordSignIn(page)
  await expect(gate(page)).toBeVisible()
  await expect(adminNav(page)).toHaveCount(0)
  await page.goto('/admin/orders')
  await expect(gate(page)).toBeVisible()
  await expect(adminNav(page)).toHaveCount(0)

  // A wrong code is refused with a message and leaves the gate closed.
  if (await page.getByRole('heading', { name: 'Enter your 6-digit code' }).count()) {
    await page.getByLabel('6-digit code').fill('000000')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(page.getByTestId('mfa-error')).toContainText(/not right|already used|too many/i)
    await expect(adminNav(page)).toHaveCount(0)
  }

  // The right code opens it, and the proof is an httpOnly cookie.
  await completeAdminMfa(page, ADMIN.email)
  await expect(adminNav(page)).toBeAttached()
  const proof = (await context.cookies()).find(c => c.name === 'bl_mfa')
  expect(proof?.httpOnly).toBe(true)
  expect(proof?.sameSite).toBe('Lax')

  // Losing or forging the proof closes the admin again, even though the sign-in session is still valid.
  await context.clearCookies({ name: 'bl_mfa' })
  await page.goto('/admin')
  await expect(gate(page)).toBeVisible()
  await context.addCookies([{ name: 'bl_mfa', value: 'u_admin.9999999999999.forged', url: new URL(page.url()).origin }])
  await page.goto('/admin')
  await expect(gate(page)).toBeVisible()
  await expect(adminNav(page)).toHaveCount(0)

  // Sign-out clears the proof.
  await completeAdminMfa(page, ADMIN.email)
  await page.getByRole('button', { name: /Account menu for/ }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login/)
  expect((await context.cookies()).some(c => c.name === 'bl_mfa')).toBe(false)
})

// Enrols from scratch through the real screens. It clears the shared mock admin's enrolment first, which would break specs that
// are running at the same time, so it only runs when asked: E2E_RESET_ADMIN_2FA=1.
test('a not-yet-enrolled admin must set up two-step sign-in: key shown, wrong code refused, recovery codes shown before the admin opens', async ({ page }) => {
  test.setTimeout(150_000)
  test.skip(!process.env.E2E_RESET_ADMIN_2FA, 'Set E2E_RESET_ADMIN_2FA=1 to run (resets the mock admin enrolment).')
  await quiet(page)
  expect((await page.request.post('/dev/reset-admin-2fa')).ok()).toBe(true)
  await passwordSignIn(page)
  await expect(page.getByRole('heading', { name: 'Set up two-step sign-in' })).toBeVisible()
  await expect(adminNav(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Start set-up' }).click()
  await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible()
  await expect(page.getByTestId('totp-secret')).toHaveText(/^[A-Z2-7]{4}( [A-Z2-7]{4}){7}$/)
  await page.getByLabel('6-digit code').fill('000000')
  await page.getByRole('button', { name: 'Confirm and turn on' }).click()
  await expect(page.getByTestId('mfa-error')).toContainText(/not right/)
  await completeAdminMfa(page, ADMIN.email) // reads the key, enters the first code, ticks "saved" and continues
  await expect(adminNav(page)).toBeAttached()
})

test('a recovery code opens the admin once', async ({ page }) => {
  test.setTimeout(150_000)
  await quiet(page)
  await passwordSignIn(page)
  await completeAdminMfa(page, ADMIN.email) // enrol if needed (this also stores the recovery codes)
  await page.context().clearCookies()
  const code = takeRecoveryCode(ADMIN.email)
  test.skip(!code, 'No recovery codes remembered for the mock admin (enrolled outside the e2e helper, or all used).')
  await passwordSignIn(page)
  await page.getByRole('button', { name: 'Use a recovery code' }).click()
  await page.getByLabel('Recovery code').fill(code as string)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(adminNav(page)).toBeAttached()
})
