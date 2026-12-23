'use client'

// Sign-out for the header, the mobile menu and the account sidebar.
// The server action only clears the session cookie and returns a plain result. The button then tells the
// header (publishSession), goes home and refreshes, so nothing keeps showing "signed in" on a page that
// stays mounted (for example when you sign out while already on the home page).
// While it runs, a full-page overlay covers the screen so the header never flashes the wrong state.
import { useRouter } from 'next/navigation'
import { useState, useTransition, type ReactNode } from 'react'
import { hideOverlay, showOverlay } from '@/components/auth-overlay'
import { flash, useToast } from '@/components/toast'
import { publishSession } from '@/components/use-session'
import { signOutQuietAction } from './_actions/auth'

export function SignOutButton({ className, children, label, onDone }: { className?: string; children: ReactNode; label?: string; onDone?: () => void }) {
  const router = useRouter()
  const toast = useToast()
  const [pending, start] = useTransition()
  const [failed, setFailed] = useState(false)

  function signOut() {
    setFailed(false)
    showOverlay('Signing you out…')
    start(async () => {
      let ok = false
      try { ok = (await signOutQuietAction()).ok } catch { /* network or server failure: handled below */ }
      if (!ok) {
        hideOverlay()
        setFailed(true)
        toast.error('Could not sign you out. Please try again.')
        return
      }
      publishSession({ signedIn: false })
      onDone?.()
      flash('Signed out.') // the toast provider lives in the layout, so it stays on screen through the navigation
      router.push('/')
      router.refresh()
      // Signing out from "/" does not change the path, so nothing else would clear the overlay. The header is already
      // updated (publishSession), so a short pause is enough for the refreshed page to settle. This button can unmount
      // (the menu closes), so the timer is not tied to the component.
      setTimeout(hideOverlay, 700)
    })
  }

  return <>
    <button type="button" className={className} disabled={pending} aria-busy={pending} aria-label={label} onClick={signOut}>{children}</button>
    {failed && <span role="alert" className="sr-only">We could not sign you out. Please try again.</span>}
  </>
}

export default SignOutButton
