'use client'

// Home-page film, shown after the "In the field" gallery.
// The link comes from Admin → Settings → Home page video (settings.homeVideoUrl). With no link the film that ships with the site
// (public/video/belluxe-film.mp4) is shown instead; the placeholder below only appears if that is ever unavailable.
//
// The page shows a wide cinematic tile (a poster with a play button), never the embed itself: embeds from YouTube,
// Vimeo and Instagram carry their own bars, names and scrollbars that cannot be styled. Pressing the tile opens the
// film in a theatre view sized to fit the screen, and only then is anything from the video host loaded.
// A video file shows a silent preview of the film itself on the tile; YouTube shows its own thumbnail; Instagram and
// Vimeo hide their pictures from us, so they get a branded poster.
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BrandMark } from '@/components/brand-logo'
import { outline, pageWidth } from '@/components/ui'
import { useSession } from '@/components/use-session'
import { parseVideoUrl, type VideoEmbed } from '@/lib/video-embed'
import { SectionHead } from './section-head'

const youtubeId = (src: string) => /\/embed\/([\w-]{11})/.exec(src)?.[1] ?? null

export function BrandVideo({ url, id = 'film', eyebrow = 'The Film', title = 'Watch the story', text = 'A short look behind the stripes, from the Belluxe Studios shoot.', index }: {
  index?: string
  url?: string
  id?: string
  eyebrow?: string
  title?: string
  text?: string
}) {
  const session = useSession()
  const video = parseVideoUrl(url)
  const isAdmin = session?.signedIn === true && session.role === 'admin'
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => { setOpen(false); opener.current?.focus() }, [])
  if (!video && !isAdmin) return null

  return <section id={id} aria-labelledby={`${id}-title`} className={`${pageWidth} py-12 sm:py-20`}>
    <SectionHead className="mb-6 max-w-xl sm:mb-10" index={index} eyebrow={eyebrow} id={`${id}-title`} title={title}>
      <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">{text}</p>
    </SectionHead>

    {!video && <div className="rounded-3xl border border-dashed border-line bg-panel p-8 text-center sm:p-12">
      <p className="font-display text-sm uppercase tracking-[.14em]">Video not set yet</p>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">Only you can see this note because you are signed in as an admin. Paste a YouTube, Vimeo or Instagram reel link, or an .mp4 link, and the clip shows here for everyone.</p>
      <Link href="/admin/settings" className={`${outline} mt-6`}>Add the video in Settings</Link>
    </div>}

    {video && <>
      <button ref={opener} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Play the film: ${title}`}
        className="group relative block aspect-[4/5] w-full overflow-hidden rounded-3xl bg-brand text-left text-white shadow-[0_30px_60px_-30px_rgba(0,0,0,.55)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-ink sm:aspect-[16/9] lg:aspect-[21/9]">
        <Poster video={video} />
        {/* Shade for the label, deepening on hover so the play button becomes the focus. */}
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/20 transition-colors duration-500 group-hover:from-black/80 group-hover:via-black/25 group-focus-visible:from-black/80" />
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
          <span className="grid size-20 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/50 backdrop-blur-md transition-all duration-500 ease-[cubic-bezier(.22,.8,.24,1)] group-hover:scale-110 group-hover:bg-white group-hover:text-brand group-focus-visible:scale-110 group-focus-visible:bg-white group-focus-visible:text-brand motion-reduce:transition-none sm:size-24">
            <svg viewBox="0 0 24 24" className="ml-1 size-8 sm:size-9" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" /></svg>
          </span>
        </span>
        <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 sm:p-8">
          <span><span className="block font-display text-xs uppercase tracking-[.2em] text-white/75">{eyebrow}</span><span className="mt-1 block font-editorial text-2xl leading-tight sm:text-4xl">{title}</span></span>
          <span className="hidden shrink-0 rounded-full border border-white/40 px-4 py-2 text-xs uppercase tracking-[.16em] backdrop-blur-sm transition-colors group-hover:bg-white group-hover:text-brand sm:inline-block">Play film</span>
        </span>
      </button>
      {open && <Theatre video={video} title={title} onClose={close} />}
    </>}
  </section>
}

/** What fills the tile before anyone presses play. */
function Poster({ video }: { video: VideoEmbed }) {
  const zoom = 'absolute inset-0 size-full object-cover transition-transform duration-[900ms] ease-[cubic-bezier(.22,.8,.24,1)] group-hover:scale-[1.06] group-focus-visible:scale-[1.06] motion-reduce:transition-none'
  const ref = useRef<HTMLVideoElement>(null)
  const [thumb, setThumb] = useState<'maxresdefault' | 'hqdefault'>('maxresdefault')

  if (video.kind === 'file') {
    // A silent loop of the film itself, on while the pointer is over the tile (touch screens keep the first frame).
    return <video ref={ref} className={zoom} src={`${video.src}#t=0.1`} muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1}
      onMouseEnter={() => { void ref.current?.play().catch(() => {}) }} onMouseLeave={() => { ref.current?.pause() }} />
  }
  const yt = video.host === 'youtube' ? youtubeId(video.src) : null
  if (yt) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`https://i.ytimg.com/vi/${yt}/${thumb}.jpg`} alt="" className={zoom} loading="lazy" onError={() => setThumb('hqdefault')} />
  }
  // Instagram and Vimeo do not give a picture without an account key, so the tile wears the brand instead.
  return <span aria-hidden="true" className="absolute inset-0 overflow-hidden bg-[radial-gradient(120%_120%_at_20%_10%,#4a5f9a_0%,#334678_45%,#1c2748_100%)]">
    <span className="absolute -right-10 top-1/2 -translate-y-1/2 opacity-15 transition-transform duration-[900ms] ease-[cubic-bezier(.22,.8,.24,1)] group-hover:scale-110 motion-reduce:transition-none"><BrandMark className="size-[28rem] max-w-none brightness-0 invert" /></span>
  </span>
}

/** The film, large, in a dark layer over the page. The video host is only contacted once this is open. */
function Theatre({ video, title, onClose }: { video: VideoEmbed; title: string; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const els = () => Array.from(panel.current?.querySelectorAll<HTMLElement>('button, a[href], iframe, video') ?? [])
    panel.current?.querySelector<HTMLElement>('button')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
      if (e.key !== 'Tab') return
      const list = els()
      if (!list.length) return
      const first = list[0], last = list[list.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow }
  }, [onClose])

  const portrait = video.kind === 'iframe' && video.portrait
  const instagram = video.kind === 'iframe' && video.host === 'instagram'
  // Autoplay where the host allows it (not Instagram). Opening the film was the shopper's own tap.
  const src = video.kind === 'iframe' && !instagram ? `${video.src}${video.src.includes('?') ? '&' : '?'}autoplay=1` : video.kind === 'iframe' ? video.src : ''

  return createPortal(
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/90 p-3 backdrop-blur-sm sm:p-8" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} className="relative flex max-h-full w-full justify-center">
        <button type="button" onClick={onClose} aria-label="Close the film" className="fixed right-3 top-3 z-10 grid size-11 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-md transition-colors hover:bg-white hover:text-black sm:right-6 sm:top-6 sm:size-12">
          <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        {video.kind === 'file' && <video className="max-h-[82vh] w-full max-w-6xl rounded-2xl bg-black shadow-2xl" src={video.src} controls autoPlay playsInline aria-label={title}>
          <p className="p-6 text-sm text-white">Your browser cannot play this video. <a className="underline" href={video.src}>Open the video file</a>.</p>
        </video>}
        {video.kind === 'iframe' && (portrait
          // Sized by height so the whole embed fits the screen with nothing to scroll (0.46 is the shape of Instagram's reel frame).
          ? <iframe src={src} title={video.title} allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="block h-[min(86dvh,900px)] max-w-full rounded-2xl border-0 bg-white shadow-2xl" style={{ aspectRatio: '0.46' }} scrolling="no" />
          : <iframe src={src} title={video.title} allow="accelerometer; autoplay; encrypted-media; fullscreen; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="block aspect-video w-full max-w-6xl rounded-2xl border-0 bg-black shadow-2xl" />)}
      </div>
    </div>,
    document.body,
  )
}

export default BrandVideo
