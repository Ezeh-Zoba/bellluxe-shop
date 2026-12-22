// Shared check for the /dev tools (outbox, mock checkout, mock password reset, banner).
//
// These pages expose mock-only behaviour (fake payments, a mailbox full of customer
// emails), so they are hidden on a REAL production deployment on Vercel unless
// ALLOW_MOCK=1 is set. Local dev, `next start` and Vercel preview deployments keep them.
export const devToolsAllowed = (): boolean =>
  !(process.env.VERCEL_ENV === 'production' && process.env.ALLOW_MOCK !== '1')
