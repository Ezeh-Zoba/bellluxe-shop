import { expect, test } from '@playwright/test'
import { quiet } from '../helpers'

test.beforeEach(async ({ page }) => { await quiet(page) })

test('Add to Bag on a product page opens the compact "Added to bag" sheet', async ({ page }) => {
  await page.goto('/shop')
  const href = await page.locator('a[href^="/shop/"]').first().getAttribute('href')
  await page.goto(href as string)
  const size = page.locator('p', { hasText: /^Size$/ }).locator('xpath=following-sibling::div//button[not(@disabled)]').first()
  if (await size.count()) await size.click()
  await page.getByRole('button', { name: /^add to bag$/i }).click()

  const sheet = page.getByRole('dialog', { name: 'Added to bag' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByText('Added to your bag')).toBeVisible()
  await expect(sheet.getByRole('link', { name: /checkout/i })).toBeVisible()
  await sheet.getByRole('button', { name: 'View bag' }).click()
  await expect(page.getByRole('dialog', { name: 'Shopping bag' })).toBeVisible()
})

test('"Keep shopping" closes the sheet and leaves the item in the bag', async ({ page }) => {
  await page.goto('/shop')
  const href = await page.locator('a[href^="/shop/"]').first().getAttribute('href')
  await page.goto(href as string)
  const size = page.locator('p', { hasText: /^Size$/ }).locator('xpath=following-sibling::div//button[not(@disabled)]').first()
  if (await size.count()) await size.click()
  await page.getByRole('button', { name: /^add to bag$/i }).click()
  await page.getByRole('button', { name: 'Keep shopping' }).click()
  await expect(page.getByRole('dialog', { name: 'Added to bag' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /shopping bag, 1 item/i })).toBeVisible()
})

test('filter options show how many pieces they give, and the button follows the selection', async ({ page }) => {
  await page.goto('/shop')
  await page.getByRole('button', { name: /^filters/i }).click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  const view = sheet.getByRole('button', { name: /^view \d+ pieces?$/i })
  await expect(view).toBeVisible()
  const total = Number(/\d+/.exec((await view.textContent()) ?? '')?.[0])
  const chip = sheet.getByRole('button', { pressed: false }).filter({ hasText: /\d+$/ }).filter({ hasNotText: /^All/ }).first()
  await expect(chip).toBeVisible()
  const promised = Number(/(\d+)$/.exec((await chip.textContent()) ?? '')?.[1])
  await chip.click()
  const after = Number(/\d+/.exec((await sheet.getByRole('button', { name: /^view \d+ pieces?$/i }).textContent()) ?? '')?.[0])
  expect(after).toBe(promised)
  expect(after).toBeLessThanOrEqual(total)
})

test('the site header is compact on phones and the sticky bars sit right under it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone check')
  await page.goto('/shop')
  const header = await page.locator('header').first().boundingBox()
  expect(header!.height).toBeLessThanOrEqual(62)
  const top = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--header-h').trim())
  expect(top).toBe('60px')
})
