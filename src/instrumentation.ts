// Runs once when a server instance starts (Next.js instrumentation hook).
//
// It never throws and never runs during `next build`; it only makes noise:
//   - On a REAL production deployment (Vercel production) that still uses mock services,
//     it logs a loud error listing them. Set ALLOW_MOCK=1 to accept this on purpose
//     (for example a public demo) and silence it.
//   - Whenever a service is set to live but its credentials are missing, it logs which
//     environment variables to add, so a half-finished go-live is obvious in the logs.
//   - In local development it prints one line saying which services are mocked.

const LIVE_REQUIREMENTS: Record<string, { label: string; env: string[] }> = {
  data: { label: 'DATA_MODE=live (Firestore)', env: ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'] },
  auth: { label: 'AUTH_MODE=live (Firebase Auth)', env: ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'NEXT_PUBLIC_FIREBASE_API_KEY'] },
  payments: { label: 'PAYMENTS_MODE=live (Paystack)', env: ['PAYSTACK_SECRET_KEY'] },
  mail: { label: 'MAIL_MODE=live (Mailtrap)', env: ['MAILTRAP_API_TOKEN', 'MAIL_FROM'] },
  storage: { label: 'STORAGE_MODE=live (Firebase Storage)', env: ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'FIREBASE_STORAGE_BUCKET'] },
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  if (process.env.NEXT_PHASE === 'phase-production-build') return

  const { modes, mockedServices } = await import('./lib/services')
  const mocked = mockedServices()

  // 1. Live services missing credentials.
  const problems = Object.entries(LIVE_REQUIREMENTS)
    .filter(([key]) => modes[key as keyof typeof modes] === 'live')
    .map(([, { label, env }]) => ({ label, missing: env.filter(name => !process.env[name]) }))
    .filter(p => p.missing.length > 0)
  if (problems.length > 0) {
    console.error(
      `[belluxe] Live services are missing configuration:\n${problems.map(p => `  - ${p.label}: set ${p.missing.join(', ')}`).join('\n')}\n  See .env.example and docs/going-live.md.`,
    )
  }

  // 2. Mock services running on a real production deployment.
  const productionDeploy = process.env.NODE_ENV === 'production' && process.env.VERCEL_ENV === 'production'
  if (mocked.length > 0 && productionDeploy && process.env.ALLOW_MOCK !== '1') {
    const bar = '='.repeat(72)
    console.error(
      [
        bar,
        ' BELLUXE: MOCK SERVICES ARE RUNNING IN PRODUCTION',
        ` Mocked: ${mocked.join(', ')}`,
        ' Orders, payments, sign-in and emails on this deployment are NOT real and',
        ' in-memory data is lost between requests on serverless.',
        ' Set DATA_MODE / AUTH_MODE / PAYMENTS_MODE / MAIL_MODE / STORAGE_MODE=live (docs/going-live.md),',
        ' or set ALLOW_MOCK=1 if this is an intentional demo.',
        bar,
      ].join('\n'),
    )
    return
  }

  // 3. A friendly note in local development.
  if (mocked.length > 0 && process.env.NODE_ENV !== 'production') {
    console.info(`[belluxe] mock services: ${mocked.join(', ')} (set the *_MODE variables to live to connect the real ones)`)
  }
}
