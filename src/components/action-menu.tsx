'use client'

// An icon button (⋯) that opens a dropdown of actions for one row/field.
// Keyboard: Enter/Space/ArrowDown opens, arrows/Home/End move, Esc closes and restores focus.
// The menu is portaled (and fixed-positioned) so table scroll containers never clip it.
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type MenuItem = { label: string; onSelect: () => void; danger?: boolean; disabled?: boolean; separatorBefore?: boolean }

export default function ActionMenu({ label, items, dots = 'horizontal' }: { label: string; items: MenuItem[]; dots?: 'horizontal' | 'vertical' }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, bottom: 0, left: 0, up: false })
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  const WIDTH = 224

  function show() {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const h = items.length * 42 + 16
    const up = r.bottom + h > innerHeight - 8 && r.top > h
    setPos({ top: r.bottom + 6, bottom: innerHeight - r.top + 6, left: Math.min(Math.max(8, r.right - WIDTH), innerWidth - WIDTH - 8), up })
    setOpen(true)
  }
  const close = (refocus = false) => { setOpen(false); if (refocus) btn.current?.focus() }

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { const t = e.target as Node; if (!menu.current?.contains(t) && !btn.current?.contains(t)) setOpen(false) }
    const away = () => setOpen(false)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('resize', away)
    window.addEventListener('scroll', away, true)
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus()
    return () => { document.removeEventListener('pointerdown', onDown); window.removeEventListener('resize', away); window.removeEventListener('scroll', away, true) }
  }, [open])

  function onKey(e: React.KeyboardEvent) {
    const els = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])]
    const i = els.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); els[(i + 1) % els.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus() }
    else if (e.key === 'Home') { e.preventDefault(); els[0]?.focus() }
    else if (e.key === 'End') { e.preventDefault(); els[els.length - 1]?.focus() }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true) }
    else if (e.key === 'Tab') close()
  }

  const host = typeof document === 'undefined' ? null : (btn.current?.closest('dialog') ?? document.body)
  return <>
    <button ref={btn} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => (open ? close() : show())} onKeyDown={e => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); show() } }}
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-transparent text-muted transition-colors hover:border-line hover:bg-panel hover:text-ink ${open ? 'border-line bg-panel text-ink' : ''}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" className={dots === 'vertical' ? 'rotate-90' : ''}><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
    </button>
    {open && host && createPortal(
      <div ref={menu} id={id} role="menu" aria-label={label} onKeyDown={onKey}
        style={{ position: 'fixed', left: pos.left, width: WIDTH, ...(pos.up ? { bottom: pos.bottom } : { top: pos.top }) }}
        className="z-[200] animate-[menu-in_.14s_ease-out] rounded-2xl border border-line bg-paper p-1.5 text-ink shadow-2xl">
        {items.map((it, k) => <div key={it.label}>
          {it.separatorBefore && k > 0 && <div role="separator" className="my-1 h-px bg-line" />}
          <button type="button" role="menuitem" disabled={it.disabled} onClick={() => { close(true); it.onSelect() }}
            style={{ fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' }}
            className={`flex min-h-10 w-full items-center rounded-xl px-3 text-left text-[14px] font-medium leading-5 transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 ${it.danger ? 'text-[#d1242a] hover:bg-[#d1242a]/10 hover:shadow-[inset_3px_0_0_#d1242a] focus-visible:bg-[#d1242a]/10 focus-visible:shadow-[inset_3px_0_0_#d1242a]' : 'hover:bg-brand-soft hover:text-brand-ink hover:shadow-[inset_3px_0_0_var(--brand-ink)] focus-visible:bg-brand-soft focus-visible:text-brand-ink focus-visible:shadow-[inset_3px_0_0_var(--brand-ink)]'}`}>{it.label}</button>
        </div>)}
      </div>, host)}
  </>
}
