// Runs in the browser before the app hydrates (Next.js instrumentation-client).
// Vercel BotID: attaches a challenge to the requests below so the server can tell people from bots. Every path
// listed here must have a matching checkBotId() call on the server (see src/lib/domain/bot.ts), or it reports a bot.
// To loosen protection, remove the entry here and the check on the server side (docs/security.md).
import { initBotId } from 'botid/client/core'

initBotId({
  protect: [
    // Route handlers.
    { path: '/api/checkout', method: 'POST' },
    { path: '/api/contact', method: 'POST' },
    { path: '/api/newsletter', method: 'POST' },
    { path: '/api/stock-alerts', method: 'POST' },
    { path: '/api/track-order', method: 'POST' },
    // Server actions (src/app/(frontend)/_actions/auth.ts) post to the page that renders the form.
    { path: '/login', method: 'POST' }, // password sign-in and the Google token handoff
    { path: '/signup', method: 'POST' }, // sign-up and the Google token handoff
    { path: '/forgot-password', method: 'POST' },
  ],
})
