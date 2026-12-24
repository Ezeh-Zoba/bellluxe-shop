import { expect, test } from '@playwright/test'
import { quiet } from './helpers'

// Visual regression: a separate category from the functional tests. The first run writes the baseline images; later runs compare.
// After a deliberate design change, review the diff in playwright-report and run `pnpm test:visual -- --update-snapshots`.
// Dynamic regions (hero video, review counts, dates) are masked or avoided by choosing stable pages.
const PAGES = [['home', '/'], ['collections', '/collections'], ['collection', '/collections/headwear'], ['shop', '/shop'], ['lookbook', '/lookbook'], ['login', '/login']] as const

for (const [name, route] of PAGES) {
  test(`visual: ${name}`, async ({ page }) => {
    await quiet(page)
    await page.addInitScript(() => { try { localStorage.setItem('belluxe-consent', 'essential') } catch { /* ignore */ } })
    await page.goto(route)
    await page.waitForLoadState('networkidle')
    await page.addStyleTag({ content: '*{animation:none!important;transition:none!important;caret-color:transparent!important}' })
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: false })
  })
}
