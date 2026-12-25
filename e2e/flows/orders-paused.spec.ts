import { expect, test } from '@playwright/test'
import { quiet, signInAsAdmin } from '../helpers'

// "Pause online orders and hide prices" (Admin > Settings): while payments are not live, shoppers see "Price soon" instead
// of prices, cannot add to the bag or check out, and the server refuses orders. Saved prices are untouched.
async function setPaused(page: import('@playwright/test').Page, on: boolean) {
  await page.goto('/admin/settings')
  const sw = page.getByRole('switch', { name: 'Pause online orders and hide prices' })
  if ((await sw.getAttribute('aria-checked')) !== String(on)) {
    await sw.click()
    await page.getByRole('button', { name: /^save changes$/i }).click()
    await expect(page.getByText('Settings saved').first()).toBeVisible()
  }
}

test('pausing orders hides prices, blocks the bag and checkout, and the server refuses orders', async ({ page, request }) => {
  await quiet(page)
  await signInAsAdmin(page)
  try {
    await setPaused(page, true)
    await page.context().clearCookies() // shopper

    await page.goto('/shop')
    await expect(page.locator('[data-price]', { hasText: 'Price soon' }).first()).toBeVisible()
    await expect(page.locator('[data-price]', { hasText: '₦' })).toHaveCount(0)

    await page.goto('/shop/lightweight-cotton-bucket-hat')
    await expect(page.getByRole('button', { name: /orders open soon/i })).toBeDisabled()

    await page.goto('/checkout')
    await expect(page.getByRole('heading', { name: /online orders open soon/i })).toBeVisible()

    const res = await request.post('/api/checkout', { data: { lines: [{ slug: 'lightweight-cotton-bucket-hat', qty: 1 }], email: 'a@example.com', name: 'A Tester' }, headers: { origin: new URL(page.url()).origin } })
    expect(res.status()).toBe(400)
    expect((await res.json()).error).toMatch(/not open yet/i)
  } finally {
    await signInAsAdmin(page)
    await setPaused(page, false)
  }
  await page.context().clearCookies()
  await page.goto('/shop')
  await expect(page.locator('[data-price]', { hasText: '₦' }).first()).toBeVisible()
})

test('the sign-up form tells people the password rules, and refuses a password that breaks them', async ({ page }) => {
  await page.goto('/signup')
  await expect(page.getByText(/lowercase letter, a number and a special character/i)).toBeVisible()
  await page.getByLabel('Full name').fill('Rule Tester')
  await page.getByLabel('Email').fill(`rules.${Date.now()}@example.com`)
  await page.getByRole('textbox', { name: 'Password' }).fill('onlyletters')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText(/must include a number and include a special character/i).first()).toBeVisible()
})
