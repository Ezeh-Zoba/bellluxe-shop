// Frame for the signed-in account area: sticky sidebar on desktop, compact header + scrollable tab strip on phones.
// Every grid column uses minmax(0,1fr) so long text can never push a card past the screen edge.
import Link from 'next/link'
import type { ReactNode } from 'react'
import { plain } from '@/components/ui'
import { getAuth } from '@/lib/services'
import type { User } from '@/lib/types'
import { AccountNav, type AccountNavLink } from './account-nav'
import { SignOutButton } from './sign-out-button'
import { VerifyEmailNotice } from './verify-email-notice'

export type AccountSection = 'overview' | 'orders' | 'rewards' | 'addresses' | 'profile'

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

export default async function AccountShell({ user, orderCount, children }: { user: Pick<User, 'name' | 'email' | 'role'> & Partial<Pick<User, 'provider' | 'emailVerified'>>; /** Kept for callers; the nav derives the active section from the URL. */ active?: AccountSection; orderCount?: number; children: ReactNode }) {
  const links: AccountNavLink[] = [
    { href: '/account', label: 'Overview', icon: <Ico n="overview" /> },
    { href: '/account/orders', label: 'Orders', icon: <Ico n="orders" />, count: orderCount },
    { href: '/account/rewards', label: 'Rewards', icon: <Ico n="rewards" /> },
    { href: '/account/addresses', label: 'Addresses', icon: <Ico n="addresses" /> },
    { href: '/account/profile', label: 'Profile', icon: <Ico n="profile" /> },
    { href: '/wishlist', label: 'Wishlist', icon: <Ico n="wishlist" /> },
    ...(user.role === 'admin' ? [{ href: '/admin', label: 'Admin', icon: <Ico n="admin" /> }] : []),
  ]
  // Only password accounts can be unverified. Live, this asks Firebase when our record still says no, so the notice
  // clears itself once the link has been opened. Shopping and checkout never depend on it.
  let verified = user.emailVerified !== false
  if (!verified && user.provider === 'password') {
    try { verified = await (await getAuth()).syncEmailVerified() } catch (err) { console.error('[account] email verification check failed', err) }
  }
  // lg:pr leaves a gutter for the floating bag button (fixed, 100px wide, 28px from the right edge) so prices are never covered.
  return <section className="mx-auto w-full max-w-[1300px] px-4 py-5 sm:px-8 sm:py-10 lg:px-12 lg:pr-[136px] 2xl:pr-12">
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start lg:rounded-3xl lg:border lg:border-line lg:bg-paper lg:p-5">
        <div className="flex items-center gap-3 lg:flex-col lg:items-start lg:gap-4">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-brand font-display text-sm text-on-brand lg:size-16 lg:text-xl">{initials(user.name)}</span>
          <div className="min-w-0 flex-1 lg:w-full">
            <p className="truncate font-editorial text-lg leading-tight lg:whitespace-normal lg:break-words lg:text-2xl">{user.name}</p>
            <p className="truncate text-[13px] text-muted sm:text-sm lg:whitespace-normal lg:break-all" style={plain} title={user.email}>{user.email}</p>
            {user.emailVerified !== undefined && verified && <p className="font-display mt-1 inline-flex items-center gap-1 text-[11px] uppercase tracking-wide text-brand-ink"><svg aria-hidden="true" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>Email verified</p>}
          </div>
          <div className="lg:hidden"><SignOutButton label="Sign out" className="grid size-11 place-items-center rounded-full border border-line text-muted hover:bg-panel hover:text-ink"><Ico n="out" size={18} /></SignOutButton></div>
        </div>

        <AccountNav links={links} />

        <div className="hidden lg:block"><SignOutButton className="font-display mt-4 flex min-h-11 w-full items-center gap-2.5 rounded-2xl border-t border-line px-4 pt-3 text-sm uppercase text-muted hover:text-ink"><Ico n="out" />Sign out</SignOutButton></div>
      </aside>

      <div className="min-w-0">
        {!verified && <VerifyEmailNotice email={user.email} />}
        {children}
      </div>
    </div>
  </section>
}

/** Class for the small outline button in a card header ("View all", "Details"): a real 44px tap target. */
export const cardAction = 'font-display inline-flex min-h-11 shrink-0 items-center rounded-full border border-line px-3.5 text-xs whitespace-nowrap uppercase sm:px-4 transition-colors hover:bg-panel'

/** Card used by every account section. */
export function Card({ title, icon, action, children, id, className = '' }: { title?: string; icon?: string; action?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  return <section id={id} className={`min-w-0 scroll-mt-28 rounded-3xl border border-line bg-paper p-3.5 sm:p-6 ${className}`}>
    {title && <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4 sm:gap-3"><h2 className="flex min-w-0 items-center gap-2.5 font-editorial text-lg sm:gap-3 sm:text-2xl">{icon && <span className="hidden size-8 shrink-0 place-items-center rounded-full bg-panel min-[380px]:grid sm:size-9"><Ico n={icon} size={16} /></span>}<span className="min-w-0">{title}</span></h2>{action}</div>}
    {children}
  </section>
}

export function EmptyState({ title, body, cta }: { title: string; body: string; cta?: ReactNode }) {
  return <div className="grid justify-items-center gap-2 rounded-2xl bg-panel px-6 py-10 text-center"><p className="font-editorial text-2xl">{title}</p><p className="max-w-xs text-sm text-muted" style={plain}>{body}</p>{cta}</div>
}
