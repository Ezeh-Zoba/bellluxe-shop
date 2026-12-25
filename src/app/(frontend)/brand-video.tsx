'use client'

// Home-page film, shown after the "In the field" gallery.
// The link comes from Admin → Settings → Home page video (settings.homeVideoUrl); with none set, the film that ships
// with the site (public/video/belluxe-film.mp4) plays.
//
// The film plays right here on the page, in a frame with the same shape as the video itself (a 9:16 clip gets a tall
// frame, a 16:9 clip a wide one), never stretched or letterboxed and never opened in a bigger view. Until it is played
// the frame shows the first picture of the film with a play button and a gentle hover zoom, like the gallery. A video
// file plays in place with its own controls. YouTube, Vimeo and Instagram links show a poster first and only load the
// host's player once someone presses play.
import Link from 'next/link'
import { useRef, useState } from 'react'
import { BrandMark } from '@/components/brand-logo'
import { outline, pageWidth } from '@/components/ui'
import { useSession } from '@/components/use-session'
import { DEFAULT_HOME_VIDEO, DEFAULT_HOME_VIDEO_RATIO, parseVideoUrl, type VideoEmbed } from '@/lib/video-embed'
import { SectionHead } from './section-head'

const youtubeId = (src: string) => /\/embed\/([\w-]{11})/.exec(src)?.[1] ?? null

/** Width ÷ height of the picture, known up front for embeds and for the film that ships with the site. */
function knownRatio(video: VideoEmbed): number | null {
  if (video.kind === 'file') return video.src === DEFAULT_HOME_VIDEO ? DEFAULT_HOME_VIDEO_RATIO : null // other files report theirs once loaded
  if (video.host === 'instagram') return 0.46 // the shape of Instagram's reel frame
  return video.portrait ? 9 / 16 : 16 / 9
}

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
  const [measured, setMeasured] = useState<number | null>(null)
  if (!video && !isAdmin) return null

  const ratio = (video && (knownRatio(video) ?? measured)) || 16 / 9
  const portrait = ratio < 0.9

  const heading = <SectionHead className="max-w-xl" index={index} eyebrow={eyebrow} id={`${id}-title`} title={title}>
    <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">{text}</p>
    {portrait && <Link href="/shop" className={`${outline} mt-7`}>Shop the pieces</Link>}
  </SectionHead>

  return <section id={id} aria-labelledby={`${id}-title`} className={`${pageWidth} py-12 sm:py-20`}>
    {!video ? <>
      <div className="mb-6 sm:mb-10">{heading}</div>
      <div className="rounded-3xl border border-dashed border-line bg-panel p-8 text-center sm:p-12">
        <p className="font-display text-sm uppercase tracking-[.14em]">Video not set yet</p>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">Only you can see this note because you are signed in as an admin. Paste a YouTube, Vimeo or Instagram reel link, or an .mp4 link, and the clip shows here for everyone.</p>
        <Link href="/admin/settings" className={`${outline} mt-6`}>Add the video in Settings</Link>
      </div>
    </> : <div className={portrait ? 'grid items-center gap-8 lg:flex lg:gap-14' : 'grid gap-6 sm:gap-10'}>
      {portrait ? <div className="lg:min-w-0 lg:flex-1">{heading}</div> : heading}
      <Player video={video} ratio={ratio} title={title} onRatio={setMeasured} center={!portrait} />
    </div>}
  </section>
}

/**
 * The frame, sized to the video's own shape and never taller than the screen. A tall (portrait) video file is shown in full on
 * phones and tablets; on large screens its frame turns shorter and wider (about 4:5 at rest) and slides open on hover, like the gallery pictures, so it
 * does not sit small in a wide page. The picture is then trimmed a little at the top and bottom (kept toward the top, where faces are), and fullscreen shows all of it.
 */
function Player({ video, ratio, title, onRatio, center }: { video: VideoEmbed; ratio: number; title: string; onRatio: (r: number) => void; center: boolean }) {
  // The width is worked out from the screen, not from the column (a percentage would collapse inside the auto-width column beside the heading).
  const frame = { aspectRatio: String(ratio), width: `min(calc(100vw - 2.5rem), calc(84svh * ${ratio}))` }
  // A tall video file, on large screens: a frame of fixed height whose width slides open on hover, like the gallery pictures
  // (the heading beside it gives way). It stays open while the film plays. The classes beat the inline shape on lg and up.
  const wide = video.kind === 'file' && ratio < 0.9
  const slide = 'lg:!aspect-auto lg:!w-auto lg:h-[min(80svh,680px)] lg:flex-[.8_1_0%] lg:min-w-0 lg:transition-[flex-grow] lg:duration-700 lg:ease-[cubic-bezier(.22,.8,.24,1)] lg:hover:grow-[1.9] lg:focus-within:grow-[1.9] lg:has-[video[controls]]:grow-[1.9] motion-reduce:lg:transition-none'
  return <div className={`relative overflow-hidden rounded-3xl bg-black shadow-[0_30px_60px_-30px_rgba(0,0,0,.55)] max-w-full max-lg:mx-auto ${center ? 'mx-auto' : 'lg:mx-0'} ${wide ? slide : 'lg:shrink-0'}`} style={frame}>
    {video.kind === 'file' ? <FilePlayer src={video.src} title={title} onRatio={onRatio} /> : <EmbedPlayer video={video} title={title} />}
  </div>
}

const playButton = 'grid size-20 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/50 backdrop-blur-md transition-all duration-500 ease-[cubic-bezier(.22,.8,.24,1)] group-hover:scale-110 group-hover:bg-white group-hover:text-brand group-focus-visible:scale-110 group-focus-visible:bg-white group-focus-visible:text-brand motion-reduce:transition-none sm:size-24'
const playIcon = <svg viewBox="0 0 24 24" className="ml-1 size-8 sm:size-9" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" /></svg>

/** A video file: its first picture until played, then the file itself with native controls, all in place. */
function FilePlayer({ src, title, onRatio }: { src: string; title: string; onRatio: (r: number) => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)
  const play = () => { setStarted(true); void ref.current?.play().catch(() => setStarted(false)) }
  return <div className="group absolute inset-0">
    <video ref={ref} src={`${src}#t=0.1`} playsInline preload="metadata" controls={started} aria-label={title}
      className={`absolute inset-0 size-full object-cover object-[50%_30%] [&:fullscreen]:object-contain transition-transform duration-[900ms] ease-[cubic-bezier(.22,.8,.24,1)] motion-reduce:transition-none ${started ? '' : 'group-hover:scale-[1.04]'}`}
      onLoadedMetadata={e => { const v = e.currentTarget; if (v.videoWidth && v.videoHeight) onRatio(v.videoWidth / v.videoHeight) }}
      onEnded={() => { setStarted(false); if (ref.current) ref.current.currentTime = 0.1 }}>
      <p className="p-6 text-sm text-white">Your browser cannot play this video. <a className="underline" href={src}>Open the video file</a>.</p>
    </video>
    {!started && <button type="button" onClick={play} aria-label={`Play the film: ${title}`} className="absolute inset-0 grid place-items-center bg-gradient-to-t from-black/60 via-transparent to-black/10 transition-colors duration-500 hover:from-black/70 focus-visible:outline-2 focus-visible:outline-offset-[-6px] focus-visible:outline-white">
      <span className={playButton}>{playIcon}</span>
    </button>}
  </div>
}

/** YouTube, Vimeo or Instagram: a poster with a play button; the host's player is only loaded on press. */
function EmbedPlayer({ video, title }: { video: Extract<VideoEmbed, { kind: 'iframe' }>; title: string }) {
  const [started, setStarted] = useState(false)
  const [thumb, setThumb] = useState<'maxresdefault' | 'hqdefault'>('maxresdefault')
  const yt = video.host === 'youtube' ? youtubeId(video.src) : null
  const zoom = 'absolute inset-0 size-full object-cover transition-transform duration-[900ms] ease-[cubic-bezier(.22,.8,.24,1)] group-hover:scale-[1.06] group-focus-visible:scale-[1.06] motion-reduce:transition-none'
  if (started) {
    const src = video.host === 'instagram' ? video.src : `${video.src}${video.src.includes('?') ? '&' : '?'}autoplay=1`
    return <iframe src={src} title={video.title} allow="accelerometer; autoplay; encrypted-media; fullscreen; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" scrolling="no" className="absolute inset-0 size-full border-0 bg-black" />
  }
  return <button type="button" onClick={() => setStarted(true)} aria-label={`Play the film: ${title}`} className="group absolute inset-0 block text-left focus-visible:outline-2 focus-visible:outline-offset-[-6px] focus-visible:outline-white">
    {yt
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={`https://i.ytimg.com/vi/${yt}/${thumb}.jpg`} alt="" className={zoom} loading="lazy" onError={() => setThumb('hqdefault')} />
      // Instagram and Vimeo give no picture without an account key, so the frame wears the brand instead.
      : <span aria-hidden="true" className="absolute inset-0 overflow-hidden bg-[radial-gradient(120%_120%_at_20%_10%,#4a5f9a_0%,#334678_45%,#1c2748_100%)]">
        <span className="absolute -right-10 top-1/2 -translate-y-1/2 opacity-15 transition-transform duration-[900ms] ease-[cubic-bezier(.22,.8,.24,1)] group-hover:scale-110 motion-reduce:transition-none"><BrandMark className="size-[28rem] max-w-none brightness-0 invert" /></span>
      </span>}
    <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-gradient-to-t from-black/60 via-transparent to-black/10 transition-colors duration-500 group-hover:from-black/70"><span className={playButton}>{playIcon}</span></span>
  </button>
}

export default BrandVideo
