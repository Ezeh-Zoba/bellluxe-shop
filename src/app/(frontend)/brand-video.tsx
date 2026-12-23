'use client'

// Home-page video clip, shown after the "In the field" gallery.
// The link comes from Admin → Settings → Home page video (settings.homeVideoUrl). With no link the section is
// hidden from shoppers; a signed-in admin sees a short placeholder that explains where to add it.
import Link from 'next/link'
import { kicker, outline, pageWidth } from '@/components/ui'
import { useSession } from '@/components/use-session'
import { parseVideoUrl } from '@/lib/video-embed'

export function BrandVideo({ url, id = 'film', eyebrow = 'The Film', title = 'Watch the story', text = 'A short look behind the stripes, from the Belluxe Studios shoot.' }: {
  url?: string
  id?: string
  eyebrow?: string
  title?: string
  text?: string
}) {
  const session = useSession()
  const video = parseVideoUrl(url)
  const isAdmin = session?.signedIn === true && session.role === 'admin'
  if (!video && !isAdmin) return null

  return <section id={id} aria-labelledby={`${id}-title`} className={`${pageWidth} pb-16 sm:pb-24`}>
    <div className="mb-8 max-w-xl sm:mb-10">
      <p className={`${kicker} text-muted`}>{eyebrow}</p>
      <h2 id={`${id}-title`} className="mt-3 font-editorial text-4xl leading-[1] sm:text-6xl">{title}</h2>
      <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">{text}</p>
    </div>

    {!video && <div className="rounded-3xl border border-dashed border-line bg-panel p-8 text-center sm:p-12">
      <p className="font-display text-sm uppercase tracking-[.14em]">Video not set yet</p>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">Only you can see this note because you are signed in as an admin. Paste a YouTube, Vimeo or Instagram reel link, or an .mp4 link, and the clip shows here for everyone.</p>
      <Link href="/admin/settings" className={`${outline} mt-6`}>Add the video in Settings</Link>
    </div>}

    {video?.kind === 'file' && <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl bg-black sm:rounded-3xl">
      {/* Captions are not available for a bare file link; the visible heading and text above describe it. */}
      <video className="aspect-video w-full" controls playsInline preload="metadata" aria-label="Belluxe Studios video">
        <source src={video.src} />
        <p className="p-6 text-sm text-white">Your browser cannot play this video. <a className="underline" href={video.src}>Open the video file</a>.</p>
      </video>
    </div>}

    {video?.kind === 'iframe' && (video.portrait && video.host === 'instagram'
      ? <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-2xl border border-line bg-paper sm:rounded-3xl">
        <iframe src={video.src} title={video.title} loading="lazy" allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="block h-[min(640px,85vh)] w-full border-0" />
      </div>
      : <div className={`mx-auto overflow-hidden rounded-2xl bg-black sm:rounded-3xl ${video.portrait ? 'max-w-sm' : 'max-w-4xl'}`}>
        <iframe src={video.src} title={video.title} loading="lazy" allow="accelerometer; encrypted-media; fullscreen; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className={`block w-full border-0 ${video.portrait ? 'aspect-[9/16]' : 'aspect-video'}`} />
      </div>)}
  </section>
}

export default BrandVideo
