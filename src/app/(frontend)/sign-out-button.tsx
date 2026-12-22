'use client'

// Sign-out for the header, the mobile menu and the account sidebar.
// The server action only clears the session cookie and returns a plain result. The button then tells the
// header (publishSession), goes home and refreshes, so nothing keeps showing "signed in" on a page that
// stays mounted (for example when you sign out while already on the home page).
import { useRouter } from 'next/navigation'
import { useState, useTransition, type ReactNode } from 'react'
import { publishSession } from '@/components/use-session'
import { signOutQuietAction } from './_actions/auth'

export function SignOutButton({ className, children, label, onDone }: { className?: string; children: ReactNode; label?: string; onDone?: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [failed, setFailed] = useState(false)

  function signOut() {
    setFailed(false)
    start(async () => {
      const result = await signOutQuietAction()
      if (!result.ok) {
        setFailed(true)
        return
      }
      publishSession({ signedIn: false })
      onDone?.()
      router.push('/')
      router.refresh()
    })
  }

  return <>
    <button type="button" className={className} disabled={pending} aria-busy={pending} aria-label={label} onClick={signOut}>{children}</button>
    {failed && <span role="alert" className="sr-only">We could not sign you out. Please try again.</span>}
  </>
}

export default SignOutButton
