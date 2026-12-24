'use client'

// Section navigation for the account area. Vertical list on desktop; on phones a swipeable strip that
// scrolls the current section into view, snaps, and shows edge fades with an arrow whenever more
// sections are hidden off-screen. Active state comes from the URL, so it always matches the page.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

export type AccountNavLink = { href: string; label: string; icon: ReactNode; count?: number }

const isOn = (pathname: string, href: string) => (href === '/account' ? pathname === '/account' : pathname === href || pathname.startsWith(`${href}/`))

export function AccountNav({ links }: { links: AccountNavLink[] }) {
  const pathname = usePathname()
  const list = useRef<HTMLUListElement>(null)
  const [more, setMore] = useState({ left: false, right: false })

  const measure = useCallback(() => {
    const el = list.current
    if (!el) return
    setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
  }, [])

  // Bring the current section into view (centered) when the page changes or the strip first renders.
  useEffect(() => {
    const el = list.current
    const current = el?.querySelector<HTMLElement>('[aria-current="page"]')
    if (el && current && el.scrollWidth > el.clientWidth) el.scrollTo({ left: current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2, behavior: 'auto' })
    measure()
  }, [pathname, measure])

  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  return <nav aria-label="Account sections" className="sticky top-(--header-h) z-20 -mx-4 mt-4 bg-paper/90 backdrop-blur-xl sm:-mx-8 lg:static lg:mx-0 lg:mt-5 lg:bg-transparent lg:backdrop-blur-none">
    <div className="relative">
      <ul ref={list} onScroll={measure} className="flex snap-x snap-proximity gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:px-8 lg:snap-none lg:flex-col lg:gap-1 lg:overflow-visible lg:p-0">
        {links.map(l => {
          const on = isOn(pathname, l.href)
          return <li key={l.href} className="snap-center">
            <Link href={l.href} aria-current={on ? 'page' : undefined} className={`font-display flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm whitespace-nowrap uppercase transition-colors lg:gap-2.5 lg:rounded-2xl ${on ? 'bg-brand text-on-brand' : 'bg-panel/70 text-muted hover:text-ink lg:bg-transparent lg:hover:bg-panel'}`}>
              {l.icon}<span className="flex-1 text-left">{l.label}</span>{!!l.count && <span className={`rounded-full px-1.5 text-[11px] ${on ? 'bg-paper text-ink' : 'bg-line'}`}>{l.count}</span>}
            </Link>
          </li>
        })}
      </ul>
      <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-0 w-8 bg-linear-to-r from-paper to-transparent transition-opacity lg:hidden ${more.left ? 'opacity-100' : 'opacity-0'}`} />
      <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 right-0 grid w-12 place-items-center bg-linear-to-l from-paper via-paper/90 to-transparent pl-4 transition-opacity lg:hidden ${more.right ? 'opacity-100' : 'opacity-0'}`}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-muted"><path d="m9 6 6 6-6 6" /></svg>
      </span>
    </div>
  </nav>
}
