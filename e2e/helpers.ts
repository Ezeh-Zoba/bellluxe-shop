import { expect, type Page } from '@playwright/test'
import { completeAdminMfa } from './admin-mfa'

export const ADMIN = { email: 'admin@belluxe.test', password: 'admin1234' }

/** Keeps the newsletter pop-up and similar overlays out of the way. Call before the first page load. */
export async function quiet(page: Page) {
  await page.addInitScript(() => {
    try { localStorage.setItem('belluxe-newsletter', JSON.stringify({ dismissedAt: Date.now() })); sessionStorage.setItem('belluxe-newsletter-shown', '1') } catch { /* ignore */ }
  })
}

/**
 * Gives this browser context its own made-up client IP (the rate limiter reads x-forwarded-for), so sign-up and
 * sign-in specs cannot be starved by other specs or agents sharing one dev server. Call before the first request.
 */
export async function ownIp(page: Page) {
  const octet = () => Math.floor(Math.random() * 250) + 1
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': `10.${octet()}.${octet()}.${octet()}` })
}

/** Adds the first in-stock product (one size or the first size) to the bag from its page. */
export async function addAnyProduct(page: Page) {
  await page.goto('/shop')
  const link = page.locator('a[href^="/shop/"]').first()
  await link.waitFor()
  await page.goto((await link.getAttribute('href')) as string)
  const add = page.getByRole('button', { name: /add to bag|select a size/i }).first()
  await add.waitFor()
  if (/select a size/i.test((await add.textContent()) ?? '')) {
    await page.locator('p', { hasText: /^Size$/ }).locator('xpath=following-sibling::div//button[not(@disabled)]').first().click()
  }
  await page.getByRole('button', { name: /add to bag|add another/i }).first().click()
}

export async function signInAsAdmin(page: Page) {
  await page.goto('/login?next=%2Fadmin')
  await page.getByLabel('Email').fill(ADMIN.email)
  await page.getByRole('textbox', { name: 'Password' }).fill(ADMIN.password)
  await page.getByRole('button', { name: /sign in|log in/i }).first().click()
  await expect(page).toHaveURL(/\/admin/)
  await completeAdminMfa(page, ADMIN.email) // the admin asks for a 6-digit code (or set-up) after the password
}

/** Places a store-pickup order through the real checkout and the mock payment page. Returns the order number (BL-…). */
export async function placePickupOrder(page: Page, email = 'pickup.tester@example.com'): Promise<string> {
  await addAnyProduct(page)
  await page.goto('/checkout')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Full name').fill('Pickup Tester')
  await page.getByRole('button', { name: /continue to delivery/i }).click()
  await page.getByRole('radio', { name: /store pickup/i }).check()
  await page.getByRole('button', { name: /continue to payment/i }).click()
  await page.getByRole('button', { name: /^pay /i }).click()
  await expect(page).toHaveURL(/\/dev\/pay/)
  await page.getByRole('button', { name: 'Pay successfully' }).click()
  await expect(page.getByRole('heading', { name: /your order is confirmed/i })).toBeVisible({ timeout: 45_000 })
  const text = (await page.getByText(/^Order BL-\d+/i).first().textContent()) ?? ''
  const id = /BL-\d+/i.exec(text)?.[0]
  if (!id) throw new Error('No order number on the confirmation page')
  return id.toUpperCase()
}
