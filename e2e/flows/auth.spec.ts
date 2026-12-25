import { expect, test } from '@playwright/test'
import { ownIp, quiet } from '../helpers'

test.beforeEach(async ({ page }) => { await ownIp(page); await quiet(page) })

test('a wrong password is refused with a clear message', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('admin@belluxe.test')
  await page.getByRole('textbox', { name: 'Password' }).fill('definitely-wrong')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.locator('#main').getByText('Incorrect email or password.')).toBeVisible()
})

test('empty and invalid sign-up fields show errors next to the fields', async ({ page }) => {
  await page.goto('/signup')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible()
})

test('a new customer can sign up and reach their account', async ({ page }) => {
  await page.goto('/signup')
  await page.getByLabel('Full name').fill('E2E Customer')
  await page.getByLabel('Email').fill(`e2e.${Date.now()}@example.com`)
  await page.getByRole('textbox', { name: 'Password' }).fill('e2e-password-1')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/account/, { timeout: 30_000 })
})

test('the admin area is closed to signed-out visitors', async ({ page }) => {
  await page.goto('/admin')
  await expect(page).not.toHaveURL(/\/admin$/)
})
