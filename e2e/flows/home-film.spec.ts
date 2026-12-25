import { expect, test, type Page } from '@playwright/test'
import { quiet, signInAsAdmin } from '../helpers'

// The home film plays in place, in a frame with the video's own shape. No bigger view opens.
async function setVideo(page: Page, url: string) {
  await page.goto('/admin/settings')
  await page.getByLabel('Home page video').fill(url)
  const save = page.getByRole('button', { name: /^save changes$/i })
  if (await save.isEnabled()) { await save.click(); await expect(page.getByText('Settings saved').first()).toBeVisible() }
}

test('with no link set, the film that ships with the site plays in place, in a frame shaped like the video', async ({ page, request }, info) => {
  await quiet(page)
  const file = await request.get('/video/belluxe-film.mp4', { headers: { range: 'bytes=0-1023' } })
  expect([200, 206]).toContain(file.status())
  expect(file.headers()['content-type']).toMatch(/video\/mp4/)

  await page.goto('/#film')
  const film = page.locator('#film')
  const play = film.getByRole('button', { name: /play the film/i })
  await play.scrollIntoViewIfNeeded()
  await expect(play).toBeVisible()
  const video = film.locator('video')
  await expect.poll(() => video.evaluate(v => (v as HTMLVideoElement).readyState)).toBeGreaterThan(0)

  // Phones and tablets get the video's own shape (720 x 1280, so 9:16); large screens get a wider, shorter frame that slides open on hover. Either way it fits the screen.
  const box = (await video.boundingBox())!
  const large = page.viewportSize()!.width >= 1024
  if (large) { expect(box.width / box.height).toBeGreaterThan(0.65); expect(box.width).toBeGreaterThan(420) } // not the narrow 9:16 strip
  else expect(box.width / box.height).toBeCloseTo(720 / 1280, 1)
  expect(box.height).toBeLessThanOrEqual(page.viewportSize()!.height)
  await page.waitForTimeout(600)
  await film.screenshot({ path: `test-results/film-${info.project.name}-default.png` })

  await play.click()
  await expect.poll(() => video.evaluate(v => !(v as HTMLVideoElement).paused)).toBe(true) // playing, here on the page
  await expect(page.getByRole('dialog', { name: /watch the story/i })).toHaveCount(0)
  expect(await page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  await expect(video).toHaveJSProperty('controls', true)
  await page.waitForTimeout(900) // let the frame finish sliding
  const after = (await video.boundingBox())!
  expect(Math.abs(after.height - box.height)).toBeLessThan(2) // never taller or shorter
  if (large) expect(after.width).toBeGreaterThan(box.width + 40) // slid open and stays open while it plays
  else expect(Math.abs(after.width - box.width)).toBeLessThan(2)
})

test('a YouTube or Instagram link also plays in place, loading the host only when played', async ({ page, browser, baseURL }) => {
  await quiet(page)
  await signInAsAdmin(page)
  try {
    for (const [url, host] of [['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube-nocookie.com'], ['https://www.instagram.com/reel/DEMOcode123/', 'instagram.com']] as const) {
      await setVideo(page, url)
      const ctx = await browser.newContext({ baseURL })
      const shopper = await ctx.newPage()
      await quiet(shopper)
      await shopper.goto('/#film')
      const film = shopper.locator('#film')
      const play = film.getByRole('button', { name: /play the film/i })
      await play.scrollIntoViewIfNeeded()
      await expect(play).toBeVisible()
      await expect(film.locator('iframe')).toHaveCount(0) // nothing from the video host yet
      await play.click()
      await expect(film.locator('iframe')).toHaveAttribute('src', new RegExp(host.replace('.', '\\.')))
      await expect(shopper.getByRole('dialog', { name: /watch the story/i })).toHaveCount(0)
      await ctx.close()
    }
  } finally {
    await setVideo(page, '')
  }
})
