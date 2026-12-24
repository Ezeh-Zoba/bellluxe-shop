'use client'

// Hover text for icon-only controls, app-wide (storefront and admin).
//
// One listener on the document finds a button or link that has no visible words of its own (just an icon) and shows its
// accessible name (aria-label, or title) in a small bubble. So every current and future icon button gets hover text without
// anyone having to remember to add it. Rules:
//   - Mouse and pen only, and keyboard focus (:focus-visible). Never on touch, where there is no hover and the bubble would stick.
//   - Only small controls (an icon button, not a product card or hero image that happens to have an aria-label).
//     Add data-tip="Text" to any element to force a bubble, or data-no-tip to opt out.
//   - The bubble is a popover, which lives in the browser's top layer, so it also shows above open drawers and dialogs.
//   - A native title would double up with the bubble, so it is moved to aria-label first (the accessible name is kept).
import { useEffect, useRef } from 'react'

const CANDIDATE = 'button, a[href], [role="button"], [role="tab"], summary, [data-tip]'
const MAX_ICON_PX = 72 // bigger than this is content (a card, a photo), not an icon button
const SHOW_DELAY_MS = 350 // a short pause so the bubble does not flicker while the pointer travels across the toolbar
const WARM_MS = 400 // after one bubble, the next one appears at once (like a native toolbar)
const GAP = 8
const MARGIN = 8

/** The words a control shows on screen. Screen-reader-only and decorative (aria-hidden) text does not count. */
function visibleText(el: Element): string {
  const clone = el.cloneNode(true) as Element
  clone.querySelectorAll('.sr-only, [aria-hidden="true"], svg, img, style, script').forEach(n => n.remove())
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/** The bubble text for a control, or '' when it should not get one. */
function tipFor(el: Element): string {
  if (el.hasAttribute('data-no-tip')) return ''
  const forced = el.getAttribute('data-tip')
  if (forced) return forced.trim()
  if (el.closest('[data-no-tip]')) return ''
  const native = el.getAttribute('title')
  const name = (el.getAttribute('aria-label') ?? native ?? '').trim()
  if (!name || visibleText(el)) return ''
  const r = el.getBoundingClientRect()
  if (!r.width || !r.height || Math.max(r.width, r.height) > MAX_ICON_PX) return ''
  if (native !== null) {
    // Hand the name to aria-label and drop the title, so the browser's own tooltip does not appear on top of ours.
    if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', native)
    el.removeAttribute('title')
  }
  return name
}

export default function HoverTips() {
  const bubble = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const tip = bubble.current
    if (!tip || typeof tip.showPopover !== 'function') return // very old browsers just get no bubble

    let target: Element | null = null
    let timer = 0
    let lastHidden = 0
    let shown = false

    const hide = () => {
      window.clearTimeout(timer)
      target = null
      if (shown) {
        shown = false
        lastHidden = Date.now()
        try { tip.hidePopover() } catch { /* already closed */ }
      }
    }

    const place = (el: Element, text: string) => {
      tip.textContent = text
      tip.style.visibility = 'hidden'
      try { tip.showPopover() } catch { return }
      const a = el.getBoundingClientRect()
      const t = tip.getBoundingClientRect()
      let top = a.bottom + GAP
      if (top + t.height > innerHeight - MARGIN) top = Math.max(MARGIN, a.top - GAP - t.height) // no room below: go above
      const left = Math.min(Math.max(MARGIN, a.left + a.width / 2 - t.width / 2), Math.max(MARGIN, innerWidth - t.width - MARGIN))
      tip.style.left = `${Math.round(left)}px`
      tip.style.top = `${Math.round(top)}px`
      tip.style.visibility = 'visible'
      shown = true
    }

    const start = (el: Element, immediate: boolean) => {
      if (el === target) return
      hide()
      const text = tipFor(el)
      if (!text) return
      target = el
      const go = () => { if (target === el && el.isConnected) place(el, text) }
      if (immediate || Date.now() - lastHidden < WARM_MS) go()
      else timer = window.setTimeout(go, SHOW_DELAY_MS)
    }

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const el = (e.target as Element | null)?.closest?.(CANDIDATE)
      if (el) start(el, false)
      else hide()
    }
    const onOut = (e: PointerEvent) => {
      if (!target) return
      const to = e.relatedTarget as Node | null
      if (to && target.contains(to)) return
      hide()
    }
    const onFocusIn = (e: FocusEvent) => {
      const el = (e.target as Element | null)?.closest?.(CANDIDATE)
      // :focus-visible = keyboard focus; a mouse click focusing a button should not pop a bubble.
      if (el && el.matches(':focus-visible')) start(el, true)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide() }

    document.addEventListener('pointerover', onOver)
    document.addEventListener('pointerout', onOut)
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', hide)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('blur', hide)
    window.addEventListener('resize', hide)
    return () => {
      hide()
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('pointerout', onOut)
      document.removeEventListener('pointerdown', hide, true)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', hide)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('blur', hide)
      window.removeEventListener('resize', hide)
    }
  }, [])

  // popover="manual": we open and close it ourselves; the UA default (centred, bordered box) is reset here.
  return <div ref={bubble} popover="manual" role="tooltip" aria-hidden="true"
    className="pointer-events-none fixed inset-auto m-0 max-w-[min(280px,calc(100vw-16px))] rounded-lg border-0 bg-ink px-2.5 py-1.5 text-xs leading-snug font-medium text-paper shadow-lg [overflow-wrap:anywhere]" />
}
