import { expect, test, type Page } from '@playwright/test'
import { ownIp, quiet } from '../helpers'

// Google sign-in with an email that already has a password account (mock mode mirrors Firebase with "One account per email
// address" on): it signs in to the SAME account. An unverified password account loses its password; a verified one keeps both.
test.beforeEach(async ({ page }) => { await ownIp(page); await quiet(page) })

async function signUp(page: Page, email: string) {
  await page.goto('/signup')
  await page.getByLabel('Full name').fill('Link Tester')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('textbox', { name: 'Password' }).fill('e2e-password-1')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/account/, { timeout: 30_000 })
}

/** The mock Google button signs in a fake account; the test picks which email it is. */
async function continueWithGoogle(page: Page, email: string) {
  await page.goto('/login')
  const button = page.getByRole('button', { name: /continue with google/i })
  await button.evaluate((b, e) => {
    const input = document.createElement('input')
    input.type = 'hidden'; input.name = 'mockEmail'; input.value = e
    b.closest('form')!.appendChild(input)
  }, email)
  await button.click()
  await expect(page).toHaveURL(/\/account/, { timeout: 30_000 })
}

async function passwordLogin(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('textbox', { name: 'Password' }).fill('e2e-password-1')
  await page.getByRole('button', { name: /^sign in$/i }).click()
}

test('Google on an unverified password account: same account, and the password is replaced by Google', async ({ page }) => {
  const email = `link.unverified.${Date.now()}@example.com`
  await signUp(page, email)
  await page.context().clearCookies()

  await continueWithGoogle(page, email)
  await expect(page.getByText('Link Tester').first()).toBeVisible() // the same account (name kept), not a new "Google Shopper"
  await expect(page.getByText('Please verify your email')).toHaveCount(0) // Google verified the address

  await page.context().clearCookies()
  await passwordLogin(page, email)
  await expect(page.getByText(/signs in with Google/i).first()).toBeVisible() // a clear pointer, not "incorrect password"
  await expect(page).toHaveURL(/\/login/)
})

test('Google on a verified password account: same account, and the password still works', async ({ page }) => {
  const email = `link.verified.${Date.now()}@example.com`
  await signUp(page, email)
  await page.goto('/dev/outbox')
  const message = page.locator('details', { hasText: email }).filter({ hasText: 'Verify your email for Belluxe Studios' }).first()
  const plain = (await message.locator('pre').first().textContent()) ?? ''
  const href = /https?:\/\/[^\s]+\/dev\/verify-email\?token=[^\s]+/.exec(plain)?.[0]
  expect(href).toBeTruthy()
  await page.goto(href as string)
  await expect(page.getByText('Email verified')).toBeVisible()
  await page.context().clearCookies()

  await continueWithGoogle(page, email)
  await expect(page.getByText('Link Tester').first()).toBeVisible()
  await page.context().clearCookies()

  await passwordLogin(page, email)
  await expect(page).toHaveURL(/\/account/, { timeout: 30_000 })
})

test('signing up with an email that already uses Google points to Google', async ({ page }) => {
  const email = `link.googleonly.${Date.now()}@example.com`
  await continueWithGoogle(page, email) // creates a Google-only account
  await page.context().clearCookies()
  await page.goto('/signup')
  await page.getByLabel('Full name').fill('Someone Else')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('textbox', { name: 'Password' }).fill('e2e-password-1')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText(/already exists through Google/i).first()).toBeVisible()
})
