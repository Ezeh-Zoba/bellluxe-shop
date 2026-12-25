import { expect, test, type Page } from '@playwright/test'
import { quiet, signInAsAdmin } from '../helpers'

// The home-page film is a wide poster tile; the video host is only contacted once a shopper presses it, and it opens in a
// theatre view that closes with Escape. Covers a YouTube link and an Instagram reel link (the two we embed).
async function setVideo(page: Page, url: string) {
  await page.goto('/admin/settings')
  const box = page.getByLabel('Home page video')
  await box.fill(url)
  const save = page.getByRole('button', { name: /^save changes$/i })
  if (await save.isEnabled()) { await save.click(); await expect(page.getByText('Settings saved').first()).toBeVisible() }
}

test('with no link set, the home page plays the film that ships with the site', async ({ page, request }, info) => {
  await quiet(page)
  const file = await request.get('/video/belluxe-film.mp4', { headers: { range: 'bytes=0-1023' } })
  expect([200, 206]).toContain(file.status())
  expect(file.headers()['content-type']).toMatch(/video\/mp4/)
  await page.goto('/#film')
  const tile = page.getByRole('button', { name: /play the film/i })
  await tile.scrollIntoViewIfNeeded()
  await expect(tile).toBeVisible()
  await page.waitForTimeout(800)
  await page.locator('#film').screenshot({ path: `test-results/film-${info.project.name}-default.png` })
  await tile.click()
  const video = page.getByRole('dialog').locator('video')
  await expect(video).toHaveAttribute('src', '/video/belluxe-film.mp4')
  await expect.poll(() => video.evaluate(v => (v as HTMLVideoElement).readyState)).toBeGreaterThan(0) // the file loads and decodes
  await page.keyboard.press('Escape')
})

test('the home film is a poster tile that opens a theatre view, for YouTube and for an Instagram reel', async ({ page, browser, baseURL }, info) => {
  await quiet(page)
  await signInAsAdmin(page)
  try {
    for (const [name, url, host] of [['youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube-nocookie.com'], ['instagram', 'https://www.instagram.com/reel/DEMOcode123/', 'instagram.com']] as const) {
      await setVideo(page, url)
      // The shopper is a separate browser, so the admin stays signed in here.
      const ctx = await browser.newContext({ baseURL })
      const shopper = await ctx.newPage()
      await quiet(shopper)
      await shopper.goto('/#film')
      const tile = shopper.getByRole('button', { name: /play the film/i })
      await tile.scrollIntoViewIfNeeded()
      await expect(tile).toBeVisible()
      await expect(shopper.locator('#film iframe')).toHaveCount(0) // nothing from the video host is loaded yet
      await shopper.waitForTimeout(600)
      await shopper.locator('#film').screenshot({ path: `test-results/film-${info.project.name}-${name}.png` })
      await tile.click()
      const dialog = shopper.getByRole('dialog', { name: /watch the story/i })
      await expect(dialog).toBeVisible()
      await expect(dialog.locator('iframe')).toHaveAttribute('src', new RegExp(host.replace('.', '\\.')))
      await shopper.waitForTimeout(500)
      await shopper.screenshot({ path: `test-results/film-${info.project.name}-${name}-open.png` })
      await shopper.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(tile).toBeFocused()
      await ctx.close()
    }
  } finally {
    await setVideo(page, '')
  }
})
