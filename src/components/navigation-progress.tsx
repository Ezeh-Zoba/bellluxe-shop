'use client'
// Thin progress bar at the very top of the screen. Starts when an internal link is clicked, finishes when the pathname changes.
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'

type Phase = 'idle' | 'running' | 'done'
type Listener = (action: 'start' | 'done') => void

const listeners = new Set<Listener>()

/** Show the bar (e.g. before a programmatic router.push). Pair with doneNavigationProgress(). */
export function startNavigationProgress() { listeners.forEach(l => l('start')) }
/** Finish the bar. Safe to call when it is not running. */
export function doneNavigationProgress() { listeners.forEach(l => l('done')) }

const FALLBACK_MS = 10_000

/** True for a plain left click on a same-origin link that goes to a different path. */
function isInternalNavigation(e: MouseEvent): boolean {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false
  const anchor = e.target instanceof Element ? e.target.closest('a') : null
  if (!anchor || !anchor.href) return false
  if (anchor.target && anchor.target !== '_self') return false
  if (anchor.hasAttribute('download')) return false
  let url: URL
  try { url = new URL(anchor.href, window.location.href) } catch { return false }
  if (url.origin !== window.location.origin) return false
  return url.pathname !== window.location.pathname
}

export default function NavigationProgress() {
  const pathname = usePathname()
  const [phase, setPhase] = useState<Phase>('idle')
  const phaseRef = useRef<Phase>('idle')
  const fallback = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const set = (p: Phase) => { phaseRef.current = p; setPhase(p) }
  const finish = () => {
    if (phaseRef.current !== 'running') return
    clearTimeout(fallback.current)
    set('done')
    clearTimeout(reset.current)
    reset.current = setTimeout(() => set('idle'), 600)
  }
  const begin = () => {
    if (phaseRef.current === 'running') return
    clearTimeout(reset.current)
    // Let the bar sit at 0 for a frame first, so the slow ease to 80% actually animates.
    set('idle')
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (phaseRef.current !== 'running') return // finished before the first frame
      set('running')
      clearTimeout(fallback.current)
      fallback.current = setTimeout(finish, FALLBACK_MS)
    }))
    phaseRef.current = 'running'
  }

  useEffect(() => {
    const listener: Listener = a => (a === 'start' ? begin() : finish())
    const onClick = (e: MouseEvent) => { if (isInternalNavigation(e)) begin() }
    listeners.add(listener)
    document.addEventListener('click', onClick)
    return () => {
      listeners.delete(listener)
      document.removeEventListener('click', onClick)
      clearTimeout(fallback.current)
      clearTimeout(reset.current)
    }
    // begin/finish only use refs and the stable state setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The new route rendered.
  useEffect(() => { finish() }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  return <div aria-hidden="true" className="nav-progress" data-state={phase} />
}
