'use client'

// Cookie consent banner.
//  - Compact, non-modal bar at the bottom: on phones ~120px tall (two lines of copy, two buttons, an inline
//    "Customise" link) sitting above the floating quick-navigation bar; sm to lg a small bottom-left card; from xl
//    a slim full-width bar that leaves the bag button (bottom-right) free. The customise panel is the full card.
//  - Essential storage (bag, sign-in session, theme, this choice) needs no consent. Analytics and marketing are off
//    until the visitor opts in. The choice is saved by src/lib/consent.ts (cookie `bl_consent`, 12 months).
//  - Never shown on /admin or /dev.
//  - Motion is `motion-safe` only. Esc closes the customise panel; focus returns to whatever opened it.
//  - `CookieSettingsButton` (exported below) reopens the panel from anywhere, e.g. the footer.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'
import {
  COOKIE_BANNER_ATTR,
  COOKIE_OPEN_EVENT,
  openCookieSettings,
  readConsent,
  writeConsent,
} from '@/lib/consent'
import { kicker } from './ui'

const BLOCKED_PREFIXES = ['/admin', '/dev']
const isBlocked = (path: string) => BLOCKED_PREFIXES.some(p => path === p || path.startsWith(`${p}/`))

const plain = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
const pill = 'font-display uppercase inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full px-3.5 text-xs transition-all active:scale-[.98] max-[340px]:px-3 sm:min-h-11 sm:px-4'

type Mode = 'hidden' | 'banner' | 'panel'

export default function CookieConsent() {
  const pathname = usePathname() ?? '/'
  const blocked = isBlocked(pathname)
  const [mode, setMode] = useState<Mode>('hidden')
  const [decided, setDecided] = useState(false)
  const [since, setSince] = useState(0)
  const [analytics, setAnalytics] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const refocusCustomise = useRef(false)
  const customiseRef = useRef<HTMLButtonElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const titleId = useId()
  const descId = useId()

  // First visit without a saved choice: show the banner.
  useEffect(() => {
    if (blocked) return
    const saved = readConsent()
    if (saved) { setDecided(true); return }
    setSince(Date.now())
    setMode('banner')
  }, [blocked])

  // "Cookie settings" links anywhere on the site reopen the panel with the saved values.
  useEffect(() => {
    if (blocked) return
    const open = () => {
      const saved = readConsent()
      setAnalytics(saved?.analytics ?? false)
      setMarketing(saved?.marketing ?? false)
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setSince(prev => prev || Date.now())
      setMode('panel')
    }
    window.addEventListener(COOKIE_OPEN_EVENT, open)
    return () => window.removeEventListener(COOKIE_OPEN_EVENT, open)
  }, [blocked])

  // Move focus into the panel when it opens (the plain banner never steals focus), and back to the
  // "Customise" button when the panel is closed without saving.
  useEffect(() => {
    if (mode === 'panel') headingRef.current?.focus()
    else if (mode === 'banner' && refocusCustomise.current) {
      refocusCustomise.current = false
      customiseRef.current?.focus()
    }
  }, [mode])

  function restoreFocus() {
    const target = opener.current
    opener.current = null
    if (target && target.isConnected) target.focus()
  }

  function save(choice: { analytics: boolean; marketing: boolean }) {
    writeConsent(choice)
    setDecided(true)
    setMode('hidden')
    restoreFocus()
  }

  function closePanel() {
    // Closing without saving: back to the banner if still undecided, otherwise just away.
    if (decided) {
      setMode('hidden')
      restoreFocus()
    } else {
      refocusCustomise.current = true
      setMode('banner')
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape' && mode === 'panel') { e.stopPropagation(); closePanel() }
  }

  if (blocked || mode === 'hidden') return null
  const panel = mode === 'panel'
  return <div
    role="dialog"
    aria-modal="false"
    aria-labelledby={titleId}
    aria-describedby={descId}
    onKeyDown={onKeyDown}
    {...(!decided ? { [COOKIE_BANNER_ATTR]: '', 'data-since': String(since) } : {})}
    className={`fixed inset-x-2 bottom-[5.25rem] z-[45] mx-auto max-w-md overflow-y-auto rounded-2xl border border-line bg-paper p-3 text-ink shadow-2xl motion-safe:animate-[page-in_.35s_ease-out] sm:bottom-[13rem] sm:left-7 sm:right-auto sm:mx-0 sm:w-[26rem] sm:rounded-3xl sm:p-5 ${panel ? 'max-h-[calc(100dvh-7rem)] sm:max-h-[min(34rem,calc(100dvh-14rem))] xl:bottom-5 xl:max-h-[min(34rem,calc(100dvh-3rem))]' : 'max-h-[40dvh] sm:max-h-[min(34rem,calc(100dvh-14rem))] xl:bottom-4 xl:left-5 xl:right-36 xl:mx-0 xl:flex xl:w-auto xl:max-w-none xl:items-center xl:gap-8 xl:overflow-visible xl:px-6 xl:py-3'}`}>
    <div className="xl:flex-1">
    <h2 id={titleId} ref={headingRef} tabIndex={-1} className={`${kicker} outline-none ${panel ? '' : 'max-sm:sr-only xl:sr-only'}`}>{panel ? 'Cookie settings' : 'Cookies'}</h2>
    <p id={descId} className={`text-xs leading-snug text-muted sm:mt-2 sm:text-sm ${panel ? 'mt-2' : 'xl:mt-0'}`} style={plain}>
      <span className={panel ? 'hidden' : 'sm:hidden'}>Essential cookies keep your bag and sign-in working. Analytics and marketing are opt-in.</span>
      <span className={panel ? '' : 'max-sm:hidden'}>We use essential storage to keep your bag and sign-in working. Analytics and marketing only run if you say yes.</span>{' '}
      <Link href="/cookies" className="whitespace-nowrap underline underline-offset-4 hover:text-ink">Cookie policy</Link>
    </p>
    </div>

    {panel && <ul className="mt-3 grid gap-2" style={plain}>
      <Option title="Essential" text="Bag, sign-in, theme and this choice. Always on." on locked />
      <Option title="Analytics" text="Helps us see which pages are used so we can improve the store." on={analytics} onChange={setAnalytics} />
      <Option title="Marketing" text="Lets us measure our own ads and show you relevant offers." on={marketing} onChange={setMarketing} />
    </ul>}

    <div className={`mt-2 flex items-center gap-1.5 sm:mt-3 sm:gap-2 flex-wrap ${panel ? '' : 'xl:mt-0 xl:shrink-0 xl:flex-nowrap'}`}>
      {panel ? <>
        <button type="button" onClick={() => save({ analytics, marketing })} className={`${pill} bg-brand text-on-brand hover:opacity-85`}>Save choices</button>
        <button type="button" onClick={() => save({ analytics: true, marketing: true })} className={`${pill} border border-line hover:bg-panel`}>Accept all</button>
        <button type="button" onClick={closePanel} className="min-h-11 px-2 text-xs text-muted underline underline-offset-4 hover:text-ink" style={plain}>Close</button>
      </> : <>
        <button type="button" onClick={() => save({ analytics: true, marketing: true })} className={`${pill} bg-brand text-on-brand hover:opacity-85`}>Accept all</button>
        <button type="button" onClick={() => save({ analytics: false, marketing: false })} className={`${pill} border border-line hover:bg-panel`}>Essential only</button>
        <button
          ref={customiseRef}
          type="button"
          onClick={() => { opener.current = customiseRef.current; setMode('panel') }}
          className="ml-auto min-h-10 px-2 text-xs text-muted underline underline-offset-4 hover:text-ink sm:ml-0 sm:min-h-11"
          style={plain}>Customise</button>
      </>}
    </div>
  </div>
}

function Option({ title, text, on, onChange, locked }: { title: string; text: string; on: boolean; onChange?: (value: boolean) => void; locked?: boolean }) {
  const labelId = useId()
  const textId = useId()
  return <li className="flex items-center justify-between gap-3 rounded-2xl border border-line px-3 py-2">
    <div className="min-w-0">
      <p id={labelId} className="text-sm font-semibold">{title}</p>
      <p id={textId} className="text-xs leading-snug text-muted">{text}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelId}
      aria-describedby={textId}
      disabled={locked}
      onClick={() => onChange?.(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full border border-line transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'bg-ink' : 'bg-panel'}`}>
      <span aria-hidden="true" className={`absolute top-0.5 left-0.5 size-5 rounded-full shadow transition-transform motion-reduce:transition-none ${on ? 'translate-x-5 bg-paper' : 'bg-muted'}`} />
    </button>
  </li>
}

/** A link-styled button that reopens the cookie settings panel. Place it in the footer: <CookieSettingsButton />. */
export function CookieSettingsButton({ children = 'Cookie settings', className, onClick, ...rest }: { children?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button
    type="button"
    {...rest}
    onClick={e => { onClick?.(e); if (!e.defaultPrevented) openCookieSettings() }}
    className={className ?? 'inline-flex min-h-11 items-center text-left hover:underline underline-offset-4'}>
    {children}
  </button>
}
