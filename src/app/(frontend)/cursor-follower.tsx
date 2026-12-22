'use client'

// Soft ring that glides behind the mouse and grows into a "View" label over products.
// Mouse only; disabled for touch and for people who prefer reduced motion.
// It hides while a panel is open (native dialogs sit above everything else).
import { useEffect, useRef } from 'react'

export default function CursorFollower() {
  const ring = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = ring.current
    if (!el) return
    let x = 0, y = 0, rx = 0, ry = 0, raf = 0, seen = false
    const tick = () => { rx += (x - rx) * .16; ry += (y - ry) * .16; el.style.transform = `translate3d(${rx}px,${ry}px,0)`; raf = requestAnimationFrame(tick) }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      x = e.clientX; y = e.clientY
      if (!seen) { seen = true; rx = x; ry = y }
      const t = e.target as Element | null
      const modal = document.querySelector('dialog[open]')
      el.dataset.state = modal ? 'hidden' : t?.closest?.('[draggable="true"]') ? 'view' : t?.closest?.('a,button,summary,label,[role="button"]') ? 'link' : 'idle'
    }
    const hide = () => { el.dataset.state = 'hidden' }
    const press = (v: boolean) => () => { if (v) el.dataset.press = '1'; else delete el.dataset.press }
    const down = press(true), up = press(false)
    document.addEventListener('pointermove', move)
    document.addEventListener('pointerdown', down)
    document.addEventListener('pointerup', up)
    document.documentElement.addEventListener('mouseleave', hide)
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('pointerup', up)
      document.documentElement.removeEventListener('mouseleave', hide)
    }
  }, [])
  return <div ref={ring} aria-hidden="true" data-state="hidden" className="cursor-follower pointer-events-none fixed top-0 left-0 z-[60]"><div className="cursor-follower-body"><span>View</span></div></div>
}
