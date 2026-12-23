// Production guard. Runs as `prebuild` (see package.json), so `pnpm build` on Vercel fails
// BEFORE a mock-backed storefront can reach production.
//
// It only acts when VERCEL_ENV === 'production'. Local dev, local builds and Vercel
// Preview builds are never affected. Escape hatch for an intentional public demo: ALLOW_MOCK=1.
const env = process.env

if (env.VERCEL_ENV !== 'production') process.exit(0)
if (env.ALLOW_MOCK === '1') {
  console.warn('[check-services] ALLOW_MOCK=1: skipping the production guard (mock services allowed on purpose).')
  process.exit(0)
}

// TEMPORARILY NOT REQUIRED (owner's decision, 2026-12-24): payments and image uploads may stay on their mocks
// for a production build until the owner says they are ready. To re-enable the full guard, empty DEFERRED.
// While PAYMENTS_MODE is not live, checkout cannot take real payments (the mock checkout at /dev/pay is hidden in production).
const DEFERRED = ['PAYMENTS_MODE', 'STORAGE_MODE']
const MODES = ['DATA_MODE', 'AUTH_MODE', 'PAYMENTS_MODE', 'MAIL_MODE', 'STORAGE_MODE'].filter(name => !DEFERRED.includes(name))
const notLive = MODES.filter(name => env[name] !== 'live')
const deferredNotLive = DEFERRED.filter(name => env[name] !== 'live')
if (deferredNotLive.length > 0) console.warn(`[check-services] Not blocking the build: ${deferredNotLive.join(', ')} not live yet (deferred on purpose).`)
const problems = []

if (notLive.length > 0) {
  problems.push(
    `These services are not live: ${notLive.map(n => `${n}=${env[n] ?? '(unset, defaults to mock)'}`).join(', ')}.\n` +
      '    Set each to "live" in Vercel -> Settings -> Environment Variables (Production), after adding its credentials.',
  )
} else {
  const secrets = ['NEWSLETTER_SECRET', 'SESSION_SECRET'].filter(n => !env[n])
  if (secrets.length > 0) {
    problems.push(
      `Missing required secrets: ${secrets.join(', ')}.\n` +
        '    Generate each with:  node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
    )
  }
}

if (problems.length > 0) {
  const bar = '='.repeat(72)
  console.error(
    [
      '',
      bar,
      ' BELLUXE: PRODUCTION BUILD BLOCKED',
      bar,
      ...problems.map(p => `  - ${p}`),
      '',
      '  Steps: docs/going-live.md. Variables: .env.example.',
      '  For a deliberate public demo with mock services, set ALLOW_MOCK=1 instead.',
      bar,
      '',
    ].join('\n'),
  )
  process.exit(1)
}
