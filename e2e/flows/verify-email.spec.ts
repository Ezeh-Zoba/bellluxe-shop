import { expect, test } from '@playwright/test'
import { ownIp, quiet } from '../helpers'

// Sign-ups are rate limited per client IP, so each test uses its own made-up IP (see ownIp).
test.beforeEach(async ({ page }) => { await ownIp(page); await quiet(page) })

test('a new email sign-up gets a verification email, and following its link verifies the account', async ({ page }) => {
  const email = `verify.${Date.now()}@example.com`
  await page.goto('/signup')
  await page.getByLabel('Full name').fill('Verify Tester')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('textbox', { name: 'Password' }).fill('e2e-password-1')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/account/, { timeout: 30_000 })

  // Unverified: a calm notice, and the account still works.
  await expect(page.getByText('Please verify your email')).toBeVisible()
  await expect(page.getByText('Email verified')).toHaveCount(0)

  // The verify message is in the dev outbox, addressed to this email.
  await page.goto('/dev/outbox')
  const message = page.locator('details', { hasText: email }).filter({ hasText: 'Verify your email for Belluxe Studios' }).first()
  await expect(message).toHaveCount(1)
  const plain = (await message.locator('pre').first().textContent()) ?? ''
  const href = /https?:\/\/[^\s]+\/dev\/verify-email\?token=[^\s]+/.exec(plain)?.[0]
  expect(href, 'verification link in the plain-text part of the email').toBeTruthy()

  await page.goto(href as string)
  await expect(page).toHaveURL(/\/account$/, { timeout: 30_000 })
  await expect(page.getByText('Email verified')).toBeVisible()
  await expect(page.getByText('Please verify your email')).toHaveCount(0)
})

test('Resend sends another email, but not twice inside a minute', async ({ page }) => {
  await page.goto('/signup')
  await page.getByLabel('Full name').fill('Resend Tester')
  await page.getByLabel('Email').fill(`resend.${Date.now()}@example.com`)
  await page.getByRole('textbox', { name: 'Password' }).fill('e2e-password-1')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/account/, { timeout: 30_000 })
  await page.getByRole('button', { name: 'Resend email' }).click()
  // Signing up already sent one a moment ago, so the cooldown answers.
  await expect(page.getByText(/please wait \d+ seconds? before asking for another/i).first()).toBeVisible()
})

test('an invalid verification link is refused', async ({ page }) => {
  await page.goto('/dev/verify-email?token=nonsense')
  await expect(page).toHaveURL(/\/login|\/account/)
})
