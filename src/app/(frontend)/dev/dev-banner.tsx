// Small "mock mode" badge, mounted once in the storefront layout. Server component: it reads
// which services are mocked (see src/lib/services/index.ts) and renders nothing when
// everything is live or on a real production deployment (see ./guard.ts).
// Collapsed by default so it never covers the page; tap it to see the detail.
import Link from 'next/link'
import { mockedServices } from '@/lib/services'
import { devToolsAllowed } from './guard'

const SERVICES: Record<string, string> = { data: 'Database', auth: 'Sign-in', payments: 'Payments', mail: 'Email', storage: 'Image uploads' }

export function DevBanner() {
  const mocked = mockedServices()
  if (mocked.length === 0 || !devToolsAllowed()) return null
  const live = Object.keys(SERVICES).filter(k => !mocked.includes(k))

  return (
    <aside aria-label="Mock services are active" className="fixed bottom-3 left-3 z-[70] max-w-[calc(100vw-1.5rem)] text-xs text-ink">
      <details className="group rounded-2xl border border-line bg-paper/95 shadow-lg backdrop-blur">
        <summary className="flex min-h-11 list-none items-center gap-2 rounded-2xl px-3 py-2 [&::-webkit-details-marker]:hidden">
          <span aria-hidden className="size-2 rounded-full bg-amber-500" />
          <span>Mock mode</span>
          <span className="font-sans normal-case tracking-normal text-muted">{mocked.length}/{Object.keys(SERVICES).length}</span>
        </summary>
        <div className="grid gap-2 border-t border-line px-3 py-3 font-sans normal-case tracking-normal">
          <ul className="grid gap-1">
            {mocked.map(k => (
              <li key={k} className="flex items-center gap-2"><span aria-hidden className="size-1.5 rounded-full bg-amber-500" />{SERVICES[k] ?? k}: <b>mock</b></li>
            ))}
            {live.map(k => (
              <li key={k} className="flex items-center gap-2 text-muted"><span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />{SERVICES[k] ?? k}: live</li>
            ))}
          </ul>
          <p className="max-w-56 text-muted">Nothing here is real. Set the *_MODE variables to live to connect each service (docs/going-live.md).</p>
          {mocked.includes('mail') && <Link href="/dev/outbox" className="inline-flex min-h-11 items-center underline underline-offset-4">Open the email outbox</Link>}
        </div>
      </details>
    </aside>
  )
}

export default DevBanner
