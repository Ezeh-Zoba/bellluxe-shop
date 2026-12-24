import { expect, test } from '@playwright/test'
import { quiet } from '../helpers'

const TIKTOK = 'https://www.tiktok.com/@belluxe03'

// Editorial product page: every photo is its own tile that opens the full-screen viewer; details sit in accordions.
test('the product page shows every photo, opens the viewer and has working accordions', async ({ page }) => {
  await quiet(page)
  await page.goto('/shop')
  const href = await page.locator('a[href^="/shop/"]').first().getAttribute('href')
  await page.goto(href!)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const tiles = page.getByRole('button', { name: /^Enlarge image \d+ of \d+$/ })
  expect(await tiles.count()).toBeGreaterThan(0)
  await tiles.first().click({ timeout: 15_000 })
  await expect(page.getByRole('dialog', { name: 'Full-screen image viewer' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Full-screen image viewer' })).toHaveCount(0)

  const delivery = page.locator('details', { hasText: 'Delivery & returns' })
  await delivery.locator('summary').click()
  await expect(delivery).toHaveAttribute('open', '')
  await expect(delivery.getByRole('link', { name: 'Shipping & returns' })).toBeVisible()
  const sizing = page.locator('details', { has: page.locator('summary', { hasText: /^Sizing/ }) })
  await sizing.locator('summary').click()
  await expect(sizing.getByRole('link', { name: /size guide/i })).toBeVisible()
})

test('the footer and the contact page carry the TikTok link and the contact email', async ({ page }) => {
  await quiet(page)
  await page.goto('/contact')
  const footer = page.locator('footer')
  await expect(footer.getByRole('link', { name: 'TikTok' })).toHaveAttribute('href', TIKTOK)
  await expect(footer.getByRole('link', { name: /@/ })).toHaveAttribute('href', /^mailto:.+@.+/)
  const card = page.getByRole('link', { name: /@belluxe03/ })
  await expect(card).toHaveAttribute('href', TIKTOK)
  await expect(page.getByRole('main').getByRole('link', { name: /@/ }).first()).toHaveAttribute('href', /^mailto:/)
})
