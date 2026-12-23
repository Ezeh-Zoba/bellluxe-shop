'use client'

// A small centred card with a spinner, shown while the whole page is about to change: signing in, creating an account,
// the Google popup, signing out, and handing off to payment. A button spinner is not enough there, because the header
// and account state change under the user.
//
//   showOverlay('Signing you in…')   // at the click
//   hideOverlay()                    // on failure, or once the new page is ready
//
// It hides itself when the route changes, on any `hideOverlay()`, and after 12 s no matter what, so it can never get stuck.
import { usePathname } from 'next/navigation'
import { useEffect, useSyncExternalStore } from 'react'
import { Spinner } from './spinner'

let text: string | null = null
let timer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

export function showOverlay(message: string) {
  text = message
  if (timer) clearTimeout(timer)
  timer = setTimeout(hideOverlay, 12000)
  emit()
}
export function hideOverlay() {
  if (timer) clearTimeout(timer)
  timer = null
  if (text !== null) { text = null; emit() }
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

/** Mount once in the layout. */
export function AuthOverlay() {
  const message = useSyncExternalStore(subscribe, () => text, () => null)
  const pathname = usePathname()
  // A completed navigation (a new page mounting or the path changing) clears it.
  useEffect(() => { hideOverlay() }, [pathname])
  if (!message) return null
  return <div className="fixed inset-0 z-[400] grid place-items-center bg-paper/60 backdrop-blur-[2px]" aria-busy="true">
    <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-2xl border border-line bg-paper px-5 py-4 text-sm text-ink shadow-2xl">
      <Spinner className="size-5" />
      <span>{message}</span>
    </div>
  </div>
}

export default AuthOverlay
