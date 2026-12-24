// End-to-end tests. They run against the app in MOCK mode (no Firebase, Paystack or Mailtrap is touched).
//   pnpm test:e2e                 functional + responsive projects
//   pnpm test:visual              visual regression screenshots only (separate on purpose)
//   E2E_BASE_URL=http://localhost:3100 pnpm test:e2e   reuse a running server
// Never point E2E_BASE_URL at a live deployment: the tests place orders and edit looks.
import { defineConfig } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 3100)
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`

// Phone widths cover the audit bands: 320 to 375, 390 to 430, 440 to 480, tablet, desktop.
const viewports = {
  'phone-320': { width: 320, height: 640 },
  'phone-375': { width: 375, height: 812 },
  'phone-430': { width: 430, height: 932 },
  'phone-480': { width: 480, height: 900 },
  'tablet-768': { width: 768, height: 1024 },
  'tablet-1024': { width: 1024, height: 768 },
  'desktop-1280': { width: 1280, height: 800 },
  'desktop-1536': { width: 1536, height: 900 },
} as const

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  // Specs share one in-memory mock database, so run them one at a time.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000, toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: { baseURL, channel: 'chrome', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: `pnpm exec next dev --port ${port}`,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    // Flows: customer, auth, admin. Phone-sized, because that is where most customers are.
    { name: 'flows-phone', testMatch: /flows\/.*\.spec\.ts/, use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'flows-desktop', testMatch: /flows\/.*\.spec\.ts/, use: { viewport: viewports['desktop-1280'] } },
    // Layout checks at every width.
    ...Object.entries(viewports).map(([name, viewport]) => ({ name: `responsive-${name}`, testMatch: /responsive\.spec\.ts/, use: { viewport } })),
    // Visual regression is a separate category: it compares pixels, not behaviour. Update with --update-snapshots after a deliberate design change.
    ...(['phone-375', 'tablet-768', 'desktop-1280'] as const).map(name => ({ name: `visual-${name}`, testMatch: /visual\.spec\.ts/, use: { viewport: viewports[name] } })),
  ],
})
