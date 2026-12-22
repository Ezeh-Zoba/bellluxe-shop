// Frame for the signed-in account area: sticky sidebar on desktop, compact header + scrollable tab strip on phones.
// Every grid column uses minmax(0,1fr) so long text can never push a card past the screen edge.
import Link from 'next/link'
import type { ReactNode } from 'react'
import { plain } from '@/components/ui'
import type { User } from '@/lib/types'
import { SignOutButton } from './sign-out-button'

export type AccountSection = 'overview' | 'orders'

const ICONS: Record<string, string> = {
  overview: 'M3 12 12 3l9 9M5 10v10h14V10',
  orders: 'M6 2h12l2 5v13H4V7ZM4 7h16M9 11h6',
  rewards: 'M4 12v8h16v-8M3 8h18v4H3ZM12 8v12M12 8C10 4 6.5 4.5 7 6.5 7.4 8 10 8 12 8ZM12 8c2-4 5.5-3.5 5-1.5C16.6 8 14 8 12 8Z',
  addresses: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0',
  wishlist: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11Z',
  admin: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6Z',
  out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
}

export function Ico({ n, size = 18, className = '' }: { n: string; size?: number; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}><path d={ICONS[n] ?? ''} /></svg>
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?'

export default function AccountShell({ user, active, orderCount, children }: { user: Pick<User, 'name' | 'email' | 'role'>; active: AccountSection; orderCount?: number; children: ReactNode }) {
  const links: { href: string; label: string; icon: string; on?: boolean; count?: number }[] = [
    { href: '/account', label: 'Overview', icon: 'overview', on: active === 'overview' },
    { href: '/account/orders', label: 'Orders', icon: 'orders', on: active === 'orders', count: orderCount },
    { href: '/account#rewards', label: 'Rewards', icon: 'rewards' },
    { href: '/account#addresses', label: 'Addresses', icon: 'addresses' },
    { href: '/account#profile', label: 'Profile', icon: 'profile' },
    { href: '/wishlist', label: 'Wishlist', icon: 'wishlist' },
    ...(user.role === 'admin' ? [{ href: '/admin', label: 'Admin', icon: 'admin' }] : []),
  ]
  return <section className="mx-auto w-full max-w-[1300px] px-4 py-5 sm:px-8 sm:py-10 lg:px-12">
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start lg:rounded-3xl lg:border lg:border-line lg:bg-paper lg:p-5">
        <div className="flex items-center gap-3 lg:flex-col lg:items-start lg:gap-4">
          <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-ink font-display text-base text-paper lg:size-16 lg:text-xl">{initials(user.name)}</span>
          <div className="min-w-0 flex-1 lg:w-full">
            <p className="truncate font-editorial text-xl leading-tight lg:text-2xl">{user.name}</p>
            <p className="truncate text-sm text-muted" style={plain}>{user.email}</p>
          </div>
          <div className="lg:hidden"><SignOutButton className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line px-4 text-xs text-muted hover:bg-panel hover:text-ink"><Ico n="out" size={16} />Sign out</SignOutButton></div>
        </div>

        <nav aria-label="Account sections" className="sticky top-[72px] z-20 -mx-4 mt-4 overflow-x-auto bg-paper/90 px-4 py-2 backdrop-blur-xl [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:static lg:mx-0 lg:mt-5 lg:overflow-visible lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          <ul className="flex w-max gap-2 lg:w-full lg:flex-col lg:gap-1">
            {links.map(l => <li key={l.href}><Link href={l.href} aria-current={l.on ? 'page' : undefined} className={`font-display flex min-h-11 shrink-0 items-center gap-2.5 rounded-full px-4 text-sm uppercase transition-colors lg:rounded-2xl ${l.on ? 'bg-ink text-paper' : 'bg-panel/70 text-muted hover:text-ink lg:bg-transparent lg:hover:bg-panel'}`}>
              <Ico n={l.icon} /><span className="flex-1 text-left">{l.label}</span>{!!l.count && <span className={`rounded-full px-1.5 text-[11px] ${l.on ? 'bg-paper text-ink' : 'bg-line'}`}>{l.count}</span>}
            </Link></li>)}
          </ul>
        </nav>

        <div className="hidden lg:block"><SignOutButton className="font-display mt-4 flex min-h-11 w-full items-center gap-2.5 rounded-2xl border-t border-line px-4 pt-3 text-sm uppercase text-muted hover:text-ink"><Ico n="out" />Sign out</SignOutButton></div>
      </aside>

      <div className="min-w-0">{children}</div>
    </div>
  </section>
}

/** Card used by every account section. */
export function Card({ title, icon, action, children, id, className = '' }: { title?: string; icon?: string; action?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  return <section id={id} className={`min-w-0 scroll-mt-28 rounded-3xl border border-line bg-paper p-4 sm:p-6 ${className}`}>
    {title && <div className="mb-4 flex items-center justify-between gap-3"><h2 className="flex min-w-0 items-center gap-3 font-editorial text-xl sm:text-2xl">{icon && <span className="grid size-9 shrink-0 place-items-center rounded-full bg-panel"><Ico n={icon} /></span>}<span className="truncate">{title}</span></h2>{action}</div>}
    {children}
  </section>
}

export function EmptyState({ title, body, cta }: { title: string; body: string; cta?: ReactNode }) {
  return <div className="grid justify-items-center gap-2 rounded-2xl bg-panel px-6 py-10 text-center"><p className="font-editorial text-2xl">{title}</p><p className="max-w-xs text-sm text-muted" style={plain}>{body}</p>{cta}</div>
}
