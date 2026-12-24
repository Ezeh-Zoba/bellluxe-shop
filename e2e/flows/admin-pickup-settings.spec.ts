import { expect, test } from '@playwright/test'
import { addAnyProduct, quiet, signInAsAdmin } from '../helpers'

// The owner sets pickup address and opening hours with day and time pickers; checkout shows them.
test('opening hours picked in the admin appear at checkout, and bad times are refused', async ({ page }) => {
  await quiet(page)
  await signInAsAdmin(page)
  await page.goto('/admin/settings')

  await page.getByLabel(/^Pickup address/).fill('12 Test Street, Lagos')
  for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']) await page.getByRole('button', { name: d, exact: true }).click()
  await page.getByLabel('Opens').fill('10:00')
  await page.getByLabel('Closes').fill('09:00')
  await expect(page.getByText('Customers will see:')).toContainText('Monday to Saturday, 10:00 AM to 9:00 AM')
  await page.getByRole('button', { name: /^save/i }).click()
  await expect(page.getByText('Closing time must be after the opening time.')).toBeVisible()

  await page.getByLabel('Closes').fill('18:00')
  await expect(page.getByText('Customers will see:')).toContainText('Monday to Saturday, 10:00 AM to 6:00 PM')
  await page.getByRole('button', { name: /^save/i }).click()
  await expect(page.getByText(/settings saved|saved/i).first()).toBeVisible()

  await addAnyProduct(page)
  await page.goto('/checkout')
  await page.getByLabel('Email').fill('hours.tester@example.com')
  await page.getByLabel('Full name').fill('Hours Tester')
  await page.getByRole('button', { name: /continue to delivery/i }).click()
  await page.getByRole('radio', { name: /store pickup/i }).check()
  await expect(page.getByText('12 Test Street, Lagos')).toBeVisible()
  await expect(page.getByText('Opening hours: Monday to Saturday, 10:00 AM to 6:00 PM')).toBeVisible()

  // Put the settings back so other specs see the defaults.
  await page.goto('/admin/settings')
  await page.getByLabel(/^Pickup address/).fill('')
  await page.getByRole('button', { name: 'Clear hours' }).click()
  await page.getByRole('button', { name: /^save/i }).click()
  await expect(page.getByText('No opening hours will be shown')).toBeVisible()
})
