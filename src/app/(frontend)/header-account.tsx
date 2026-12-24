'use client'

// Account controls for the storefront header and the mobile menu.
// The catalog pages are static, so "who is signed in" is read in the browser from /account/session
// (see components/use-session.ts). Until that answers, the icon links to /account, which sends signed-out
// visitors to /login and returns them to /account afterwards, so the first click always lands somewhere right.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useSession } from '@/components/use-session'
import { SignOutButton } from './sign-out-button'

const glyphs = {
  user: 'M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  right: 'M3 12h17m-6-6 6 6-6 6',
}

function Glyph({ name }: { name: keyof typeof glyphs }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>
}

const initialsOf = (name: string, email: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? `${words[0][0]}${words[words.length - 1][0]}` : (words[0] ?? email).slice(0, 1)
  return letters.toUpperCase()
}

/** Round avatar: the Google profile picture when there is one (and it loads), otherwise the person's initials. */
function Avatar({ name, email, picture, small }: { name: string; email: string; picture?: string; small?: boolean }) {
  const [broken, setBroken] = useState(false)
  return <span aria-hidden="true" className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-brand font-semibold ${small ? 'size-6 text-[9px]' : 'size-8 text-[11px]'} tracking-wide text-on-brand ring-1 ring-line`}>
    {initialsOf(name, email)}
    {/* Google's picture host is not a Next image domain and the photo is tiny, so a plain img is right here. */}
    {picture && !broken && <img src={picture} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="absolute inset-0 size-full object-cover" />}
  </span>
}

/** A visitor who arrives through a referral link and signs up later still credits the referrer. */
function useReferralCapture() {
  useEffect(() => {
    try {
      const ref = new URLSearchParams(location.search).get('ref')?.trim()
      if (ref && /^[A-Za-z0-9_-]{3,64}$/.test(ref)) localStorage.setItem('belluxe-ref', ref)
    } catch { /* Storage can be blocked; the code in the signup link still works. */ }
  }, [])
}

export function HeaderAccount({ iconClass }: { iconClass: string }) {
  const session = useSession()
  useReferralCapture()
  const known = session !== undefined
  const signedIn = session?.signedIn === true
  const first = signedIn ? session.name.trim().split(/\s+/)[0] : ''
  const label = !known ? 'Account' : signedIn ? `Your account${first ? `, ${first}` : ''}` : 'Sign in'

  return <>
    <Link href={known && !signedIn ? '/login' : '/account'} aria-label={label} title={label} className={`${iconClass} relative max-xl:hidden`}>
      {signedIn ? <Avatar name={session.name} email={session.email} picture={session.picture} /> : <Glyph name="user" />}
    </Link>
    {signedIn && <SignOutButton label="Sign out" className={`${iconClass} max-xl:hidden`}><Glyph name="out" /></SignOutButton>}
  </>
}

const row = 'flex min-h-12 w-full items-center justify-between border-b border-line text-left text-sm'

/** Account rows inside the mobile menu drawer. `onNavigate` closes the drawer. */
export function MenuAccount({ onNavigate }: { onNavigate: () => void }) {
  const session = useSession()
  const arrow = <Glyph name="right" />

  if (session === undefined) return <Link href="/account" className={row} onNavigate={onNavigate}>Account{arrow}</Link>
  if (!session.signedIn) {
    return <>
      <Link href="/login" className={row} onNavigate={onNavigate}>Sign in{arrow}</Link>
      <Link href="/signup" className={row} onNavigate={onNavigate}>Create account{arrow}</Link>
    </>
  }
  return <>
    <Link href="/account" className={row} onNavigate={onNavigate}>
      <span className="min-w-0 truncate">{session.name.trim() || 'Account'}</span>
      {/* Same 19px-wide slot as the arrows on the other rows, so the avatar's centre lines up with theirs. A 24px avatar overhangs it by only 2.5px each side. */}
      <span className="flex w-[19px] shrink-0 items-center justify-center"><Avatar small name={session.name} email={session.email} picture={session.picture} /></span>
    </Link>
    <Link href="/account/orders" className={row} onNavigate={onNavigate}>My orders{arrow}</Link>
    {session.role === 'admin' && <Link href="/admin" className={row} onNavigate={onNavigate}>Admin{arrow}</Link>}
    <SignOutButton className={row} onDone={onNavigate}>Sign out<Glyph name="out" /></SignOutButton>
  </>
}
