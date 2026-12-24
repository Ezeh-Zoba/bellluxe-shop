import { expect, test } from '@playwright/test'
import { placePickupOrder, quiet, signInAsAdmin } from '../helpers'

// A customer's pickup order moves through the admin to "ready", the customer sees it, and the email is sent (mock outbox).
test('admin marks a pickup order ready; the customer sees it on the tracking page', async ({ page, browser }) => {
  await quiet(page)
  const email = `ready.${Date.now()}@example.com`
  const id = await placePickupOrder(page, email)

  const admin = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const a = await admin.newPage()
  await quiet(a)
  await signInAsAdmin(a)
  await a.goto(`/admin/orders?q=${id}`)
  const row = a.locator('tr', { hasText: id }).first()
  await expect(row).toBeVisible()
  await expect(row.getByText('Pickup').first()).toBeVisible()
  await row.getByRole('button', { name: 'Start processing' }).click()
  await expect(a.getByRole('button', { name: 'Mark ready for pickup' }).first()).toBeVisible()
  await a.getByRole('button', { name: 'Mark ready for pickup' }).first().click()
  await expect(a.getByText('Ready for pickup').first()).toBeVisible()

  await page.goto(`/track-order?order=${id}`)
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: /track|find|look/i }).first().click()
  await expect(page.getByText('Your order is ready for collection')).toBeVisible()

  await a.goto('/dev/outbox')
  await expect(a.getByText(/ready for collection|ready to collect/i).first()).toBeVisible()
  await admin.close()
})
