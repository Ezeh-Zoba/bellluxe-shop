import { expect, test } from '@playwright/test'
import { quiet, signInAsAdmin } from '../helpers'

// Admin creates a look from existing products; the storefront Lookbook shows it and links to the product pages.
test('a look built in the admin appears on the Lookbook and can be removed', async ({ page }) => {
  await quiet(page)
  await signInAsAdmin(page)
  await page.goto('/admin/looks')
  await expect(page.getByRole('heading', { name: 'Looks' })).toBeVisible()

  const title = `E2E Look ${Date.now()}`
  await page.getByRole('button', { name: '+ New look' }).first().click()
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel(/^Description/).fill('Created by an automated test.')
  const boxes = page.getByRole('dialog').getByRole('checkbox')
  await boxes.nth(0).check()
  await boxes.nth(1).check()
  await expect(page.getByText('Complete the look:')).toBeVisible()
  await page.getByRole('button', { name: 'Save look' }).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()

  await page.goto('/lookbook')
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await expect(page.locator('article', { hasText: title }).locator('a[href^="/shop/"]').first()).toBeVisible()

  // Draft looks never reach customers.
  await page.goto('/admin/looks')
  // A production build paints before React hydrates, so a very early click can be lost: retry until the menu opens.
  await expect(async () => {
    await page.getByRole('button', { name: `Actions for ${title}` }).click({ timeout: 3_000 })
    await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete look' }).click()
  await expect(page.getByRole('heading', { name: title })).toHaveCount(0)
  await page.goto('/lookbook')
  await expect(page.getByRole('heading', { name: title })).toHaveCount(0)
})

test('a look needs at least two products', async ({ page }) => {
  await quiet(page)
  await signInAsAdmin(page)
  await page.goto('/admin/looks')
  await page.getByRole('button', { name: '+ New look' }).first().click()
  await page.getByLabel('Title', { exact: true }).fill('Too small')
  await page.getByRole('dialog').getByRole('checkbox').first().check()
  await page.getByRole('button', { name: 'Save look' }).click()
  await expect(page.getByText(/at least two products/i).first()).toBeVisible()
})
