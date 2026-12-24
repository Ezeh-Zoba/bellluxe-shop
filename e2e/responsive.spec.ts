import { expect, test } from '@playwright/test'
import { quiet } from './helpers'

// Layout check at every width in playwright.config.ts: no sideways scrolling, and nothing text-sized under the iOS zoom threshold.
const ROUTES = ['/', '/shop', '/collections', '/collections/headwear', '/lookbook', '/about', '/contact', '/faq', '/shipping-returns', '/size-guide', '/cart', '/checkout', '/login', '/signup', '/track-order']

for (const route of ROUTES) {
  test(`no horizontal overflow on ${route}`, async ({ page }) => {
    await quiet(page)
    await page.goto(route)
    await page.waitForLoadState('networkidle')
    const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
    expect(scroll, `page is ${scroll}px wide in a ${client}px window`).toBeLessThanOrEqual(client)
  })
}

test('form controls use 16px text so phones do not zoom in', async ({ page }) => {
  await quiet(page)
  await page.goto('/contact')
  const small = await page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea')]
    .filter(el => (el as HTMLElement).offsetParent !== null)
    .map(el => ({ name: (el as HTMLInputElement).name || el.tagName, size: parseFloat(getComputedStyle(el).fontSize) }))
    .filter(x => x.size < 16))
  expect(small).toEqual([])
})
