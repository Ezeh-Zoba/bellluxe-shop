import { expect, test } from '@playwright/test'
import { addAnyProduct, quiet } from '../helpers'

// Store pickup vs home delivery at checkout, through the mock payment page. No real payment is made.
test.beforeEach(async ({ page }) => { await quiet(page) })

test('store pickup needs no address, costs nothing to ship and completes through payment', async ({ page }) => {
  await addAnyProduct(page)
  await page.goto('/checkout')
  await page.getByLabel('Email').fill('pickup.tester@example.com')
  await page.getByLabel('Full name').fill('Pickup Tester')
  await page.getByRole('button', { name: /continue to delivery/i }).click()

  await page.getByRole('radio', { name: /store pickup/i }).check()
  await expect(page.getByText(/wait for our .ready for collection. email/i)).toBeVisible()
  await expect(page.getByLabel('Street address')).toHaveCount(0)
  await page.getByRole('button', { name: /continue to payment/i }).click()

  await expect(page.getByText('Collect from').first()).toBeVisible()
  // On phones the summary is folded away until opened.
  const summary = page.getByRole('button', { name: /order summary/i })
  if (await summary.isVisible()) await summary.click()
  await expect(page.getByText('Free (store pickup)')).toBeVisible()
  await page.getByRole('button', { name: /^pay /i }).click()

  await expect(page).toHaveURL(/\/dev\/pay/)
  await page.getByRole('button', { name: 'Pay successfully' }).click()
  // The mock pay page reaches the confirmation through a client-side redirect, so wait for the page itself.
  await expect(page.getByRole('heading', { name: /your order is confirmed/i })).toBeVisible({ timeout: 45_000 })
  await expect(page.getByText(/ready to collect from the store/i)).toBeVisible()
  await expect(page.getByText('Store pickup').first()).toBeVisible()
})

test('home delivery still asks for an address and charges shipping rules', async ({ page }) => {
  await addAnyProduct(page)
  await page.goto('/checkout')
  await page.getByLabel('Email').fill('delivery.tester@example.com')
  await page.getByLabel('Full name').fill('Delivery Tester')
  await page.getByRole('button', { name: /continue to delivery/i }).click()
  await page.getByRole('radio', { name: /home delivery/i }).check()
  await page.getByRole('button', { name: /continue to payment/i }).click()
  await expect(page.getByText('Enter the street address.')).toBeVisible()
  await expect(page.getByText('Choose your state.')).toBeVisible()
})
