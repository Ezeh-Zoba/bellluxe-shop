'use client'

// The admin frame: sidebar, header, theme switch and the signed-in admin's menu.
// It lives in the layout, so it stays on screen while each section's page loads.
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import ActionMenu from '@/components/action-menu'
import { BrandMark } from '@/components/brand-logo'
import { signOutAction } from './actions'
import { sections } from './sections'
import { Spinner } from '@/components/spinner'
import { AdminBusyBar, Avatar, btn, nm, ToastProvider, useToast } from './ui'

const icons: Record<string, string> = {
  '': 'M3 12 12 3l9 9M5 10v10h14V10', products: 'M4 7l8-4 8 4v10l-8 4-8-4ZM4 7l8 4 8-4M12 11v10', orders: 'M6 2h12l2 5v13H4V7ZM4 7h16M9 11h6', inventory: 'M3 7h18M5 7v13h14V7M9 11h6',
  customers: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0', collections: 'M4 5h7v7H4Zm9 0h7v7h-7ZM4 14h7v7H4Zm9 0h7v7h-7Z', markets: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.500 5.600 12 3Z', newsletter: 'M3 6h18v12H3ZM3 7l9 7 9-7', messages: 'M4 5h16v11H9l-5 4Z', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM4 12h2m12 0h2M12 4v2m0 12v2',
}
const Ico = ({ d }: { d: string }) => <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>

export type AdminAppProps = {
  admin: { name: string; email: string }
  /** orders: paid orders waiting to be packed. stock: products that are low or sold out. */
  badges: { orders: number; stock: number; messages: number }
  /** Services still running on mock adapters, e.g. ['data', 'mail']. Empty once everything is live. */
  mocked: string[]
  children: ReactNode
}

export default function AdminApp(props: AdminAppProps) {
  return <ToastProvider><AdminBusyBar /><Shell {...props} /></ToastProvider>
}

function Shell({ admin, badges, mocked, children }: AdminAppProps) {
  const router = useRouter()
  const pathname = usePathname() ?? '/admin'
  const active = pathname.replace(/^\/admin\/?/, '').split('/')[0] ?? ''
  const [dark, setDark] = useState(false)
  const [menu, setMenu] = useState(false)
  const toast = useToast()
  const [signingOut, setSigningOut] = useState(false)
  // The action redirects to /login on success (the page unloads, so the overlay stays up until then); on a failure it comes back here.
  async function signOut() {
    if (signingOut) return
    setSigningOut(true)
    try { await signOutAction() } catch { toast.error('Could not sign you out. Check your connection and try again.'); setSigningOut(false) }
  }
  useEffect(() => { try { const t = localStorage.getItem('belluxe-theme'); setDark(t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) } catch { /* ignore */ } }, [])
  useEffect(() => { try { localStorage.setItem('belluxe-theme', dark ? 'dark' : 'light'); document.documentElement.dataset.theme = dark ? 'dark' : 'light' } catch { /* ignore */ } }, [dark])
  useEffect(() => { setMenu(false) }, [pathname])

  const badge = (slug: string) => (slug === 'orders' ? badges.orders : slug === 'inventory' ? badges.stock : slug === 'messages' ? badges.messages : 0)
  const total = badges.orders + badges.stock + badges.messages
  const label = (slug: string, name: string) => { const n = badge(slug); return n > 0 ? `${name}, ${n} ${slug === 'orders' ? 'to pack' : slug === 'messages' ? 'unread' : 'low or sold out'}` : name }
  const nav = (
    <nav aria-label="Admin" className="mt-6 grid gap-1">{sections.map(s => <Link key={s.slug} href={`/admin${s.slug ? `/${s.slug}` : ''}`} aria-current={s.slug === active ? 'page' : undefined} aria-label={label(s.slug, s.name)}
      className={`flex min-h-11 items-center gap-3 rounded-full px-4 text-sm transition-colors ${s.slug === active ? 'bg-brand text-on-brand' : 'text-muted hover:bg-panel hover:text-ink'}`}><Ico d={icons[s.slug] ?? icons['']} />{s.name}
      {badge(s.slug) > 0 && <span aria-hidden="true" className="ml-auto rounded-full bg-[#d1242a] px-2 py-0.5 text-xs text-white">{badge(s.slug)}</span>}</Link>)}</nav>
  )

  return <div data-theme={dark ? 'dark' : 'light'} className="min-h-screen bg-panel p-2 text-ink sm:p-3 lg:p-4">
    <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[400] focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-paper">Skip to content</a>
    <div className="mx-auto max-w-[1700px] lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-4">
      {menu && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMenu(false)} aria-hidden="true" />}
      <aside className={`${menu ? 'fixed inset-y-2 left-2 z-50 w-[280px] overflow-y-auto' : 'hidden'} rounded-3xl bg-paper p-5 lg:sticky lg:top-4 lg:block lg:h-[calc(100dvh-2rem)] lg:w-auto lg:overflow-y-auto`}>
        <div className="flex items-start justify-between gap-3"><Link href="/" aria-label="Belluxe Studios admin, back to the store" className="flex items-center gap-2.5"><BrandMark className="size-10" /><span className="flex flex-col leading-none"><span className="font-editorial text-3xl">BELLUXE</span><span className="mt-1 text-[10px] tracking-[.4em] text-muted">ADMIN</span></span></Link>
          <button type="button" aria-label="Close menu" onClick={() => setMenu(false)} className="-mt-1 -mr-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-panel lg:hidden"><Ico d="m5 5 14 14M19 5 5 19" /></button></div>
        {nav}
        {mocked.length > 0 && <div className="mt-8 rounded-2xl bg-panel p-4 text-sm"><p className="font-semibold" style={nm}>Demo mode</p>
          <p className="mt-1 text-muted" style={nm}>Running on mock {mocked.join(', ')}. Nothing touches a real account yet.</p>
          {mocked.includes('mail') && <a href="/dev/outbox" className="mt-2 inline-block underline underline-offset-4" style={nm}>Open the email outbox</a>}</div>}
      </aside>

      <div className="mt-2 min-w-0 lg:mt-0">
        <header className="flex items-center justify-between gap-3 rounded-3xl bg-paper px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3"><button type="button" className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line lg:hidden" aria-label={total > 0 ? `${menu ? 'Close' : 'Open'} menu, ${total} item${total === 1 ? '' : 's'} need attention` : `${menu ? 'Close' : 'Open'} menu`} aria-expanded={menu} onClick={() => setMenu(!menu)}><Ico d={menu ? 'm5 5 14 14M19 5 5 19' : 'M3 7h18M3 12h18M3 17h18'} />
              {total > 0 && !menu && <span aria-hidden="true" className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-[#d1242a] px-1 text-[11px] leading-5 font-semibold text-white ring-2 ring-paper">{total > 99 ? '99+' : total}</span>}</button>
            <p suppressHydrationWarning className="hidden text-sm text-muted sm:block">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:block"><Link href="/" className={`${btn} whitespace-nowrap`}>View store</Link></span>
            <button type="button" className="inline-flex size-11 items-center justify-center rounded-full border border-line hover:bg-panel" aria-pressed={dark} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setDark(!dark)}><Ico d={dark ? 'M12 4V2m0 20v-2M4 12H2m20 0h-2M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z' : 'M20.5 15A8.5 8.5 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z'} /></button>
            <div className="ml-1 hidden min-w-0 text-right leading-tight md:block"><p className="truncate text-sm font-semibold" style={nm}>{admin.name}</p><p className="truncate text-xs text-muted" style={nm}>{admin.email}</p></div>
            <Avatar name={admin.name} />
            <ActionMenu label={`Account menu for ${admin.name}`} items={[
              { label: 'Store settings', onSelect: () => router.push('/admin/settings') },
              { label: 'View store', onSelect: () => router.push('/') },
              { label: signingOut ? 'Signing out…' : 'Sign out', danger: true, separatorBefore: true, disabled: signingOut, onSelect: () => { void signOut() } },
            ]} />
          </div>
        </header>

        {signingOut && <div role="status" aria-live="polite" className="fixed inset-0 z-[300] grid place-items-center bg-paper/70 backdrop-blur-sm"><p className="inline-flex items-center gap-3 rounded-full bg-paper px-6 py-3 text-sm shadow-xl ring-1 ring-line" style={nm}><Spinner className="size-5" />Signing out…</p></div>}
        <main id="admin-main" tabIndex={-1} className="mt-2 rounded-3xl bg-paper p-5 outline-none sm:p-8 lg:mt-4">{children}</main>
      </div>
    </div>
  </div>
}
