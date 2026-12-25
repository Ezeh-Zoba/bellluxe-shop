import { expect, test, type Page } from '@playwright/test'
import { quiet, signInAsAdmin } from '../helpers'

// Multi-market prices. Nigeria is the default and looks exactly as before. An admin switches the US on and prices one
// piece in dollars; shoppers who choose the US then see only priced pieces, in dollars, and cannot check out yet.
const PIECE = 'LIGHTWEIGHT COTTON BUCKET HAT' // in stock in the mock catalogue
const PIECE_SLUG = 'lightweight-cotton-bucket-hat'
const OTHER_SLUG = 'belluxe-studios' // has no US price

const footerSelector = (page: Page) => page.locator('footer').getByRole('button', { name: /country and currency/i })

async function setUs(page: Page, on: boolean, price: string) {
  await page.goto('/admin/markets')
  const box = page.getByLabel(`${PIECE} price in United States`).filter({ visible: true })
  await box.fill(price)
  const savePrices = page.getByRole('button', { name: /^save prices/i })
  if (await savePrices.isEnabled()) {
    await savePrices.click()
    await expect(page.getByText(/prices saved for 1 product/i).first()).toBeVisible()
  }
  const sw = page.getByRole('switch', { name: 'Sell in United States' })
  if ((await sw.getAttribute('aria-checked')) !== String(on)) {
    await sw.click()
    await page.getByRole('button', { name: /^save countries/i }).click()
    await expect(page.getByText('Countries saved').first()).toBeVisible()
  }
}

test('another country is invisible until it is switched on, then shoppers can choose it and see its own prices', async ({ page, context, browser, baseURL }) => {
  const problems: string[] = []
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()) })
  await quiet(page)

  // 1. Out of the box: Nigerian only. No selector, naira prices.
  await page.goto('/shop')
  await expect(page.locator('[data-price]', { hasText: '₦' }).first()).toBeVisible()
  await expect(footerSelector(page)).toHaveCount(0)

  // 2. The owner prices one piece in dollars and switches the US on.
  await signInAsAdmin(page)
  await setUs(page, true, '55.50')
  await page.context().clearCookies() // back to being a shopper

  try {
    // 3. A shopper picks the US.
    await quiet(page)
    await page.goto('/shop')
    await expect(footerSelector(page)).toBeVisible()
    await footerSelector(page).click()
    await page.getByRole('radio', { name: /United States/ }).click()
    await expect(page.getByText(/prices now in USD/i).first()).toBeVisible()
    await expect.poll(async () => (await context.cookies()).find(c => c.name === 'bl_market')?.value).toBe('US')

    // Dollars, no naira, and only the priced piece is listed.
    await expect(page.locator('[data-price]', { hasText: '$55.50' }).first()).toBeVisible()
    await expect(page.locator('[data-price]', { hasText: '₦' })).toHaveCount(0)
    await expect(page.locator(`a[href="/shop/${OTHER_SLUG}"]`)).toHaveCount(0)

    // The choice survives a reload (no flash of naira once the page has settled).
    await page.reload()
    await expect(page.locator('[data-price]', { hasText: '$55.50' }).first()).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-market', 'US')

    // A piece with no US price says so instead of showing a naira price.
    await page.goto(`/shop/${OTHER_SLUG}`)
    await expect(page.getByText(/not sold in United States yet/i)).toBeVisible()

    // The priced piece can be bagged, but checkout does not charge naira to a US shopper.
    await page.goto(`/shop/${PIECE_SLUG}`)
    const add = page.getByRole('button', { name: /add to bag|select a size/i }).first()
    await add.waitFor()
    if (/select a size/i.test((await add.textContent()) ?? '')) await page.locator('p', { hasText: /^Size$/ }).locator('xpath=following-sibling::div//button[not(@disabled)]').first().click()
    await page.getByRole('button', { name: /add to bag/i }).first().click()
    await page.goto('/cart')
    await expect(page.locator('[data-price]', { hasText: '$55.50' }).first()).toBeVisible()
    await expect(page.getByText(/quoted for each order/i).first()).toBeVisible()
    await page.goto('/checkout')
    await expect(page.getByRole('heading', { name: /orders to united states open soon/i })).toBeVisible()

    // Switching to Nigeria keeps the bag and brings back the naira checkout.
    await page.getByRole('button', { name: /shop in nigeria/i }).click()
    await expect(page.getByRole('heading', { name: /orders to united states open soon/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /continue to delivery/i })).toBeVisible()
    await expect(page.locator('[data-price]', { hasText: '$' })).toHaveCount(0)

    // 4. A first-time visitor from the US (Vercel sends the country in a header) is shown dollars and told so. Their own choice then wins.
    const geo = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-vercel-ip-country': 'US' } })
    const g = await geo.newPage()
    await quiet(g)
    await g.goto('/shop')
    await expect(g.locator('[data-price]', { hasText: '$55.50' }).first()).toBeVisible()
    await expect(g.getByText(/showing prices in usd for united states/i).first()).toBeVisible()
    await footerSelector(g).click()
    await g.getByRole('radio', { name: /Nigeria/ }).click()
    await g.reload()
    await expect(g.locator('[data-price]', { hasText: '₦' }).first()).toBeVisible()
    await expect(g.locator('[data-price]', { hasText: '$' })).toHaveCount(0)
    await geo.close()

    // A visitor from a country the store does not sell to simply gets Nigeria.
    const other = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-vercel-ip-country': 'FR' } })
    const o = await other.newPage()
    await quiet(o)
    await o.goto('/shop')
    await expect(o.locator('[data-price]', { hasText: '₦' }).first()).toBeVisible()
    await other.close()

    expect(problems.filter(p => /hydrat/i.test(p)), 'no hydration errors').toEqual([])
  } finally {
    // Put the store back to Nigeria only, so other specs see the defaults.
    await signInAsAdmin(page)
    await setUs(page, false, '')
  }
})

// An admin adds a country that is not built in (Ghana, in cedis), prices a piece for it, shoppers can choose it, and
// removing it again takes it away from shoppers while keeping the typed prices out of the way.
test('an admin can add a country with its own currency, price a piece in it, and remove it again', async ({ page, context }) => {
  await quiet(page)
  await signInAsAdmin(page)
  await page.goto('/admin/markets')
  try {
    // Add Ghana: the currency defaults to the country's usual one.
    // Bring the form on screen and let the page stop scrolling first: the dropdown closes when the page scrolls under it.
    await page.getByRole('heading', { name: /add a country/i }).scrollIntoViewIfNeeded()
    await page.waitForTimeout(800)
    await page.getByRole('button', { name: /^country to add/i }).click()
    await expect(page.getByRole('listbox', { name: 'Country to add' })).toBeVisible()
    await page.keyboard.type('ghana') // type-ahead, then choose
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /^currency: GHS/i })).toBeVisible()
    await page.getByRole('button', { name: /^add ghana$/i }).click()
    await expect(page.getByText(/ghana added/i).first()).toBeVisible()

    // It is now a country with a switch, a price column and a row on the product form.
    await expect(page.getByRole('switch', { name: 'Sell in Ghana' })).toHaveAttribute('aria-checked', 'true')
    const box = page.getByLabel(`${PIECE} price in Ghana`).filter({ visible: true })
    await box.fill('480')
    await page.getByRole('button', { name: /^save prices/i }).click()
    await expect(page.getByText(/prices saved for 1 product/i).first()).toBeVisible()

    // Shoppers can choose it and see cedis, not naira.
    const shop = await context.newPage()
    await quiet(shop)
    await shop.goto('/shop')
    await shop.locator('footer').getByRole('button', { name: /country and currency/i }).click()
    await shop.getByRole('radio', { name: /Ghana/ }).click()
    await expect(shop.locator('[data-price]', { hasText: 'GH₵480.00' }).first()).toBeVisible()
    await expect(shop.locator('[data-price]', { hasText: '₦' })).toHaveCount(0)
    await shop.close()
  } finally {
    // Clean up: clear the price, then remove the country so other specs see Nigeria only.
    await page.goto('/admin/markets')
    const leftover = page.getByLabel(`${PIECE} price in Ghana`).filter({ visible: true })
    if (await leftover.count()) {
      await leftover.fill('')
      const save = page.getByRole('button', { name: /^save prices/i })
      if (await save.isEnabled()) { await save.click(); await expect(page.getByText(/prices saved/i).first()).toBeVisible() }
      await page.getByRole('button', { name: 'Remove Ghana' }).click()
      await page.getByRole('button', { name: /^remove country$/i }).click()
      await expect(page.getByText(/ghana removed/i).first()).toBeVisible()
    }
  }

  // Once removed, a shopper who had picked Ghana is simply shown Nigeria.
  await page.context().clearCookies()
  await context.addCookies([{ name: 'bl_market', value: 'GH', url: page.url() }])
  await page.goto('/shop')
  await expect(page.locator('[data-price]', { hasText: '₦' }).first()).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-market', 'NG')
})
