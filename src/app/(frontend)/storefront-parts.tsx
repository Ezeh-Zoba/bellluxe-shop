'use client'

// Small pieces shared by the storefront shell and the product page: icons, wordmark, product picture, drawer, lightbox.
import Image from 'next/image'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BrandMark } from '@/components/brand-logo'
import { money } from '@/components/money'
import { TIKTOK_URL } from '@/lib/brand-contact'
import type { Item, Photo } from '@/lib/store-data'
import { button, heading } from '@/components/ui'

const glyphs = {
  search: 'M21 21l-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  user: 'M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  bag: 'M5 8h14l2 13H3L5 8ZM9 10V6a3 3 0 1 1 6 0v4',
  moon: 'M20.5 15A8.5 8.5 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z',
  sun: 'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  right: 'M3 12h17m-6-6 6 6-6 6', left: 'M21 12H4m6-6-6 6 6 6',
  menu: 'M3 7h18M3 12h18M3 17h18', home: 'M3 11 12 3l9 8v10h-6v-6H9v6H3Z', shirt: 'M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0Z', close: 'm5 5 14 14M19 5 5 19',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', sliders: 'M3 6h18M3 12h18M3 18h18M7 4v4m10 2v4M9 16v4',
}
export type Glyph = keyof typeof glyphs
export const iconClass = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors hover:bg-current/5'
export const title = heading
export const cash = money // whole naira, e.g. ₦45,000
// Instagram comes from Admin → Settings. TikTok is fixed in src/lib/brand-contact.ts. The X link is still a placeholder.
const socialLinks = (instagramUrl?: string) => [
  { name: 'Instagram', href: instagramUrl || 'https://www.instagram.com/__belluxe' },
  { name: 'X (Twitter)', href: 'https://x.com/' },
  { name: 'TikTok', href: TIKTOK_URL },
]
export function Socials({ instagramUrl }: { instagramUrl?: string }) {
  const SOCIALS = socialLinks(instagramUrl)
  const svg = { 'aria-hidden': true, viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return <ul className="mt-5 flex gap-2" aria-label="Social media">{SOCIALS.map(s => <li key={s.name}><a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.name} className="inline-flex size-11 items-center justify-center rounded-full border border-line transition-colors hover:bg-brand hover:text-on-brand">
    {s.name === 'Instagram' && <svg {...svg}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r=".7" fill="currentColor" stroke="none" /></svg>}
    {s.name.startsWith('X') && <svg {...svg} fill="currentColor" stroke="none"><path d="M18.2 2.5h3.1l-6.8 7.7 8 11.3h-6.3l-4.9-6.9-6 6.9H2.2l7.3-8.3L1.8 2.5h6.4l4.4 6.3 5.6-6.3Zm-1.1 17.1h1.7L7 4.3H5.2Z" /></svg>}
    {s.name === 'TikTok' && <svg {...svg}><path d="M14 3v11.2a3.7 3.7 0 1 1-3.7-3.7M14 3c.3 2.5 2 4.3 4.7 4.6" /></svg>}
  </a></li>)}</ul>
}
export const chip = (on: boolean) => `min-h-10 rounded-full border px-4 text-sm transition-colors ${on ? 'border-brand bg-brand text-on-brand' : 'border-line hover:bg-panel'}`
export const nav = [['Shop', '/shop'], ['New Arrivals', '/shop?category=New+Arrivals'], ['Collections', '/collections'], ['Reviews', '/reviews'], ['About', '/about']]
export type Line = { slug: string; variant: number; size: string; qty: number }
export type Selection = { item: Item; variant: number }

export function Icon({ name, fill = false }: { name: Glyph; fill?: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>
}
// The wheel mark (public/brand/logo-mark.png, see components/brand-logo.tsx) beside the text wordmark.
export function Wordmark() {
  // Sized in three steps so the header never outgrows a phone: under 380px (small phones), 380px to sm, then the full size.
  return <span className="inline-flex items-center gap-1.5 min-[380px]:gap-2 sm:gap-2.5"><BrandMark className="size-7 min-[380px]:size-8 sm:size-11" /><span className="inline-flex flex-col items-center leading-none"><span className="font-editorial text-[20px] leading-none tracking-[-.03em] min-[380px]:text-[24px] sm:text-[34px]">BELLUXE</span><span className="mt-1 text-[8px] font-semibold tracking-[.3em] min-[380px]:text-[9px] sm:text-xs sm:tracking-[.35em]">STUDIOS</span></span></span>
}
// Every product picture is framed 4:5 by its parent and fills it (object-cover), so grids, rails, bag lines and the
// gallery all read the same. Only the full-screen viewer (`full`) shows the whole photo (object-contain).
export function Picture({ photo, cover, eager, zoom = false, full = false }: { photo?: Photo | null; cover?: boolean; eager?: boolean; zoom?: boolean; full?: boolean }) {
  const [failed, fail] = useState<string>()
  const [loaded, setLoaded] = useState(false)
  return photo && failed !== photo.url ? <>{!loaded && <span aria-hidden="true" className="skeleton absolute inset-0 !rounded-none" />}<Image ref={el => { if (el?.complete) setLoaded(true) }} onLoad={() => setLoaded(true)} src={photo.url} alt={photo.alt} fill preload={eager} sizes={cover || full ? '100vw' : '(max-width:640px) 75vw, (max-width:1024px) 45vw, 32vw'} draggable={false} onError={() => fail(photo.url)} className={`${full ? 'object-contain' : 'object-cover object-center'} ${zoom ? 'transition-transform duration-500 group-hover:scale-110' : ''}`} /></> :
    <div className="absolute inset-0 grid place-items-center bg-[#ded9ce] px-4 text-center text-sm font-medium tracking-wide text-[#342f27]">Belluxe Studios · Image unavailable</div>
}
export function Drawer({ title: label, children, close, wide, sheet, dark }: { title: string; children: ReactNode; close: () => void; wide?: boolean; sheet?: boolean; dark: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const active = document.activeElement as HTMLElement | null
    dialog?.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { dialog?.close(); document.body.style.overflow = old; active?.focus() }
  }, [])
  return <dialog ref={ref} data-theme={dark ? 'dark' : 'light'} aria-label={label} onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === e.currentTarget) close() }} className={`${sheet ? 'fixed inset-x-0 top-auto bottom-0 m-0 h-auto max-h-[90dvh] w-full max-w-none animate-[sheet-up_.3s_ease-out] rounded-t-3xl lg:mx-auto lg:mb-6 lg:max-w-xl lg:rounded-3xl' : `fixed inset-y-0 right-0 left-auto m-0 h-dvh sm:rounded-l-3xl max-h-none w-full ${wide ? 'sm:max-w-[780px]' : 'sm:max-w-[480px]'}`} bg-paper text-ink backdrop:bg-black/55`}>
    <div className="min-h-full">
      {sheet && <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 rounded-full bg-line" />}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-paper px-5 py-3 sm:px-7"><h2 className="font-editorial text-2xl">{label}</h2><button type="button" aria-label="Close panel" className={iconClass} onClick={close}><Icon name="close" /></button></div>
      <div className="p-5 sm:p-7">{children}</div>
    </div>
  </dialog>
}

export function Lightbox({ photos, start, close }: { photos: Photo[]; start: number; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [i, setI] = useState(start)
  const touch = useRef(0)
  const go = (d: number) => setI(x => (x + d + photos.length) % photos.length)
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close() }, [])
  const nav = 'absolute z-10 inline-flex size-12 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/30'
  return <dialog ref={ref} aria-label="Full-screen image viewer" onCancel={e => { e.preventDefault(); close() }} onKeyDown={e => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }} onTouchStart={e => { touch.current = e.touches[0].clientX }} onTouchEnd={e => { const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1) }} className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden bg-black p-0 text-white backdrop:bg-black">
    <div className="absolute inset-0 sm:inset-10"><Picture photo={photos[i]} full eager /></div>
    <button type="button" autoFocus aria-label="Close full-screen viewer" onClick={close} className={`${nav} top-4 right-4`}><Icon name="close" /></button>
    {photos.length > 1 && <><button type="button" aria-label="Previous image" onClick={() => go(-1)} className={`${nav} top-1/2 left-4 -translate-y-1/2`}><Icon name="left" /></button><button type="button" aria-label="Next image" onClick={() => go(1)} className={`${nav} top-1/2 right-4 -translate-y-1/2`}><Icon name="right" /></button></>}
    <p aria-live="polite" className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm tracking-widest">{i + 1} / {photos.length}</p>
  </dialog>
}

export const images = (p: Item, v = 0) => p.variants[v]?.photos.length ? p.variants[v].photos : p.photos.length ? p.photos : p.variants[0]?.photos ?? []

export function BagArt({ count = 0 }: { count?: number }) {
  return <div className="relative">
    <svg aria-hidden="true" viewBox="0 0 120 150" className="w-full drop-shadow-[0_12px_14px_rgba(25,24,21,.22)]">
      {count > 0 && <path d="M28 50 38 30l16 9 14-13 20 14 8 10Z" fill="#cfc8b9" stroke="#191815" strokeWidth="2" strokeLinejoin="round" />}
      <path d="M38 48C38 6 82 6 82 48" fill="none" stroke="#191815" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M14 48h92l6 92q0 6-6 6H14q-6 0-6-6Z" fill="#fff" stroke="#191815" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M88 48h18l6 92q0 6-6 6H92Z" fill="#ece9e1" />
      <path d="M14 48h92v9H14Z" fill="#191815" opacity=".07" />
      <text x="56" y="96" textAnchor="middle" fontSize="17" fontWeight="700" fill="#191815" style={{ fontFamily: 'var(--font-editorial)', letterSpacing: '-.04em' }}>BELLUXE</text>
      <text x="56" y="110" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#191815" letterSpacing="3.2">STUDIOS</text>
      <path d="M22 118h68" stroke="#191815" strokeWidth=".8" opacity=".35" />
    </svg>
    {count > 0 && <span className="absolute -top-1 -right-1 grid min-w-6 place-items-center rounded-full bg-brand px-1.5 py-0.5 text-xs font-bold text-on-brand">{count}</span>}
  </div>
}

export type AddFn = (p: Item, variant: number, size: string, qty: number, from?: DOMRect, quiet?: boolean, mini?: boolean) => void
