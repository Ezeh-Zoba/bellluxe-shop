'use client'

// Home hero: fixed headline and buttons over full-bleed background images that crossfade.
// Pauses on hover/focus, has a pause button, dots, arrows, swipe, and respects reduced motion.
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { Item } from '@/lib/store-data'

// Background slides, in order: the campaign photos in public/brand. A product shot can be added back with
// `{ slug: 'belluxe-studios' }`, which is matched to the catalog product (and skipped if it has no photo). `pos` is the CSS object-position that keeps the
// people in frame when a portrait photo is cropped to the wide banner. Add, remove or reorder entries to change the show.
type SlideSpec = { photo: string; name: string; pos?: string } | { slug: string }
const SLIDES: SlideSpec[] = [
  { photo: '/brand/gallery-1.jpg', name: 'Belluxe rugby tops by the paddock fence', pos: '50% 45%' },
  { photo: '/brand/gallery-3.jpg', name: 'Belluxe Studios campaign, on location', pos: '50% 62%' },
  { photo: '/brand/gallery-2.jpg', name: 'The striped Belluxe rugby top', pos: '50% 32%' },
  { photo: '/brand/gallery-4.jpg', name: 'Belluxe Studios campaign, vineyard', pos: '50% 55%' },
]
const DELAY = 5500
const glyph = { right: 'M3 12h17m-6-6 6 6-6 6', left: 'M21 12H4m6-6-6 6 6 6', play: 'M7 4l13 8-13 8Z', pause: 'M8 5v14M16 5v14' }
// Round 44px controls (the global touch-target rule keeps anything smaller at 44px on phones anyway) with a dark glass fill so they read over any photo, light or dark theme.
const ctrl = 'inline-flex size-11 items-center justify-center rounded-full border border-white/50 bg-black/35 text-white backdrop-blur-sm transition-colors hover:bg-black/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
const Svg =({ d }: { d: string }) => <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>

export default function Hero({ products }: { products: Item[]; dark?: boolean }) {
  const slides = SLIDES.flatMap((s, k) => {
    // `inset`: campaign photos are portrait and only ~480 px wide, so on large screens they fill the right two-thirds of the banner
    // (not the full width) and fade into brand blue on the left, where the headline is. Phones show the photo full-bleed behind the text.
    if ('photo' in s) return [{ key: `photo-${k}`, name: s.name, src: s.photo, pos: s.pos ?? '50% 50%', inset: true }]
    const p = products.find(x => x.slug === s.slug)
    return p?.photos[0] ? [{ key: s.slug, name: p.name, src: p.photos[0].url, pos: '50% 50%', inset: false }] : []
  })
  const [i, setI] = useState(0)
  const [hover, setHover] = useState(false)
  const [manual, setManual] = useState(false) // user pressed pause
  const [reduce, setReduce] = useState(true) // assume reduced until known, so nothing animates before hydration
  const n = slides.length
  useEffect(() => { setReduce(matchMedia('(prefers-reduced-motion: reduce)').matches) }, [])
  const playing = !reduce && !manual && !hover && n > 1
  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setI(x => (x + 1) % n), DELAY)
    return () => clearTimeout(t)
  }, [playing, i, n])
  const go = (d: number) => setI(x => (x + d + n) % n)
  let startX = 0
  if (!n) return null

  return <section aria-roledescription="carousel" aria-label="Campaign" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}
    onTouchStart={e => { startX = e.touches[0].clientX }} onTouchEnd={e => { const dx = e.changedTouches[0].clientX - startX; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1) }}
    className="relative isolate flex min-h-[min(150vw,640px)] items-center max-sm:items-end overflow-hidden bg-[#5a4d3d] text-[#fffaf0] lg:bg-[#334678] sm:min-h-[590px] lg:min-h-[min(48vw,720px)]">

    {/* Background images */}
    {slides.map((s, k) => <div key={s.key} role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}: ${s.name}`} aria-hidden={k !== i} className="absolute inset-0 -z-10"
      style={{ opacity: k === i ? 1 : 0, transform: reduce || k === i ? 'scale(1)' : 'scale(1.08)', transition: reduce ? 'none' : 'opacity 1.2s ease, transform 7s ease-out' }}>
      {/* Wide screens: the photo takes the right two-thirds of the banner and runs back under the headline. A brand-blue wash fades it in from the left,
          so the text always sits on solid blue or a soft blue-tinted photo, with no hard seam. */}
      <div className={`absolute inset-0 ${s.inset ? 'lg:left-auto lg:w-[clamp(560px,66vw,1180px)]' : ''}`}>
        <Image src={s.src} alt={s.name} fill priority={k === 0} sizes={s.inset ? '(min-width: 1024px) 66vw, 100vw' : '100vw'} className="object-cover" style={{ objectPosition: s.pos }} draggable={false} />
        {s.inset && <div aria-hidden="true" className="absolute inset-0 hidden lg:block" style={{ background: 'linear-gradient(to right, #334678 0%, rgb(51 70 120 / .88) 14%, rgb(51 70 120 / .55) 32%, rgb(51 70 120 / .18) 52%, transparent 70%)' }} />}
      </div>
    </div>)}
    <div aria-hidden="true" className="absolute inset-0 -z-[5] lg:hidden bg-linear-to-r from-[#181510]/36 via-[#181510]/10 to-transparent max-sm:bg-linear-to-t max-sm:from-[#181510]/80 max-sm:via-[#181510]/30 max-sm:via-45% max-sm:to-transparent max-sm:to-70%" />
    {/* Bottom scrim: keeps the dots, counter and arrows readable over bright photos in both themes */}
    <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-[5] h-28 bg-linear-to-t sm:h-44 from-[#181510]/35 via-[#181510]/10 to-transparent" />

    {/* Fixed copy */}
    <div className="mx-auto w-full max-w-[1600px] px-5 pt-12 pb-20 sm:px-9 sm:pt-20 sm:pb-28 lg:px-14">
      <div className="max-w-[640px]">
        <div className="flex items-center gap-3"><span className="h-px w-8 bg-[#d2b997]" /><p className="font-display text-xs font-medium uppercase tracking-[.24em] text-[#f0d4ae]">Belluxe Studios / Campaign 01</p></div>
        <h1 className="mt-4 font-editorial text-[clamp(2.25rem,6.4vw,6.4rem)] sm:mt-6 leading-[1] text-[#fffaf0] [text-shadow:0_2px_22px_rgb(24_21_16/.45)]">Knowledge<br />Is <em className="text-[#e7d3b5]">Power.</em></h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-[#fbf3e6] [text-shadow:0_1px_14px_rgb(24_21_16/.5)] sm:mt-6 sm:text-lg">Contemporary streetwear, seen through the lens of Belluxe Studios.</p>
        <div className="mt-5 flex gap-2 sm:mt-8 sm:flex-wrap sm:gap-3">
          <Link href="/shop" className="font-display uppercase inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#f8f4e9] px-6 text-sm font-medium text-[#191815] max-sm:min-h-11 max-sm:flex-1 max-sm:gap-1 max-sm:whitespace-nowrap max-sm:px-2 max-sm:text-xs max-[360px]:text-[11px] max-sm:[&_svg]:hidden transition-all hover:bg-white active:scale-[.98]">Shop Collection <Svg d={glyph.right} /></Link>
          <Link href="/lookbook" className="font-display uppercase inline-flex min-h-12 items-center justify-center rounded-full border border-[#f8f4e9]/70 px-6 text-sm font-medium text-white max-sm:min-h-11 max-sm:flex-1 max-sm:whitespace-nowrap max-sm:px-2 max-sm:text-xs max-[360px]:text-[11px] transition-colors hover:bg-white/15">Discover More</Link>
        </div>
      </div>
    </div>

    {/* Controls */}
    <div className="absolute inset-x-0 bottom-0 z-10">
      <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-4 px-5 pb-3 sm:px-9 sm:pb-5 lg:px-14 lg:pr-28 xl:pr-32">
        <div className="flex items-center gap-2" role="group" aria-label="Choose background image">
          {slides.map((s, k) => <button key={s.key} aria-label={`Show image ${k + 1}: ${s.name}`} aria-current={k === i} onClick={() => setI(k)} className="flex h-11 min-w-11 items-center justify-center px-1">
            <span className={`relative block h-1.5 overflow-hidden rounded-full bg-white/45 shadow-[0_0_0_1px_rgb(0_0_0/.15)] transition-all duration-300 ${k === i ? 'w-12' : 'w-4'}`}>
              {k === i && <span key={`${i}-${playing}`} className="absolute inset-0 origin-left rounded-full bg-white" style={{ animation: playing ? `hero-progress ${DELAY}ms linear forwards` : undefined }} />}
            </span></button>)}
        </div>
        <div className="flex items-center gap-1">
          <span className="mr-2 text-sm font-medium tabular-nums max-sm:hidden text-white [text-shadow:0_1px_6px_rgb(0_0_0/.6)]">{String(i + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}</span>
          {!reduce && n > 1 && <button type="button" aria-label={manual ? 'Play slideshow' : 'Pause slideshow'} onClick={() => setManual(m => !m)} className={ctrl}><Svg d={manual ? glyph.play : glyph.pause} /></button>}
          {n > 1 && <><button type="button" aria-label="Previous image" onClick={() => go(-1)} className={`${ctrl} max-sm:hidden`}><Svg d={glyph.left} /></button>
            <button type="button" aria-label="Next image" onClick={() => go(1)} className={`${ctrl} max-sm:hidden`}><Svg d={glyph.right} /></button></>}
        </div>
      </div>
    </div>
    <p aria-live={playing ? 'off' : 'polite'} className="sr-only">{`Image ${i + 1} of ${n}: ${slides[i].name}`}</p>
  </section>
}
