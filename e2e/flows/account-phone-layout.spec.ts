import { expect, test } from '@playwright/test'
import { quiet } from '../helpers'

// Seeded mock customer (see src/lib/services/db/seed.ts).
async function signInAsCustomer(page: import('@playwright/test').Page) {
  await page.goto('/login?next=%2Faccount')
  await page.getByLabel('Email').fill('customer@belluxe.test')
  await page.getByRole('textbox', { name: 'Password' }).fill('customer1234')
  await page.getByRole('button', { name: /sign in|log in/i }).first().click()
  await expect(page).toHaveURL(/\/account/)
}

// Codes and ids are short single lines with a copy icon; titles and the email never break mid-word.
test('account pages keep codes on one line and titles whole on a small phone', async ({ page }, info) => {
  test.skip(info.project.name !== 'flows-phone', 'phone layout only')
  await page.setViewportSize({ width: 340, height: 780 })
  await quiet(page)
  await signInAsCustomer(page)

  for (const path of ['/account', '/account/rewards']) {
    await page.goto(path)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0)
  }

  await page.goto('/account/rewards')
  const copyCode = page.getByRole('button', { name: 'Copy referral code' })
  await expect(copyCode).toBeVisible()
  const box = await copyCode.boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(40) // a real tap target
  expect(box!.height).toBeGreaterThanOrEqual(40)
  // The code sits on one line beside its copy icon.
  const codeText = page.locator('p[title]').first()
  const h = (await codeText.boundingBox())!.height
  expect(h).toBeLessThan(26)

  // Card titles on the overview are whole words (no break inside "Rewards").
  await page.goto('/account')
  const title = page.getByRole('heading', { level: 2, name: 'Rewards' })
  await expect(title).toBeVisible()
  expect((await title.boundingBox())!.height).toBeLessThan(40)
  // The email under the name is on one line.
  const email = page.locator('aside p[title="customer@belluxe.test"]')
  expect((await email.boundingBox())!.height).toBeLessThan(24)
})
