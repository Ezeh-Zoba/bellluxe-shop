// Campaign photo gallery, shown on the home page and the About page.
// The photos live in public/brand (gallery-1..4.jpg). Replace the files, or edit PHOTOS, to change them.
// Every photo opens the brand's Instagram page (settings.instagramUrl), like a feed grid.
// No hooks, so it works in server and client components alike.
// Large screens: a row of tall panels where the hovered (or keyboard-focused) photo widens and the others make room, in pure CSS.
// Phones and tablets keep the two-column grid, since there is no hover on touch screens.
import Image from 'next/image'
import Link from 'next/link'
import { outline, pageWidth } from '@/components/ui'
import { SectionHead } from './section-head'
import { instagramHandle } from '@/lib/video-embed'

const DEFAULT_INSTAGRAM = 'https://www.instagram.com/__belluxe'

const PHOTOS = [
  { src: '/brand/gallery-1.jpg', alt: 'A couple in black and white Belluxe rugby tops leaning on a wooden fence beside a white horse.' },
  { src: '/brand/gallery-2.jpg', alt: 'A woman in sunglasses, a Belluxe striped rugby top and a white skirt stands close to a white horse.' },
  { src: '/brand/gallery-3.jpg', alt: 'A man in a Belluxe rugby top stands behind a woman seated on a wooden step in white boots, with two white horses and green hills behind them.' },
  { src: '/brand/gallery-4.jpg', alt: 'A woman in a Belluxe striped rugby top rests on a wooden stool beside a cream horse, with vineyards behind.' },
]

export function InstagramGlyph({ size = 20, className }: { size?: number; className?: string }) {
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r=".7" fill="currentColor" stroke="none" /></svg>
}

export function BrandGallery({ id, eyebrow = 'The Gallery', title = 'In the field', text = 'Stripes, open country and white horses. Stills from the Belluxe Studios shoot.', cta = true, instagramUrl, tone = 'plain', index }: {
  /** `soft` lays the section on a faint brand-blue band (used on the home page to set it apart from its neighbours). */
  tone?: 'plain' | 'soft'
  index?: string
  id?: string
  eyebrow?: string
  title?: string
  text?: string
  /** Show the "Shop the collection" button. */
  cta?: boolean
  /** Profile the photos open. Falls back to the brand page. */
  instagramUrl?: string
}) {
  const ig = instagramUrl || DEFAULT_INSTAGRAM
  const handle = instagramHandle(ig)
  return <section id={id} aria-labelledby={`${id ?? 'brand-gallery'}-title`} className={tone === 'soft' ? 'border-y border-line bg-brand-soft' : ''}>
   <div className={`${pageWidth} py-12 sm:py-20`}>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
      <SectionHead className="max-w-xl" index={index} eyebrow={eyebrow} id={`${id ?? 'brand-gallery'}-title`} title={title}>
        <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">{text}</p>
      </SectionHead>
      <div className="flex flex-wrap gap-3">
        <a href={ig} target="_blank" rel="noopener noreferrer" className={outline}><InstagramGlyph />Follow {handle}<span className="sr-only"> on Instagram (opens in a new tab)</span></a>
        {cta && <Link href="/shop" className={outline}>Shop the collection</Link>}
      </div>
    </div>
    {/* Two columns on phones; from lg up a flex row whose hovered panel grows (flex-grow 1 to 3) while the rest shrink. */}
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:flex lg:h-[min(44vw,620px)] lg:gap-4">
      {PHOTOS.map((p, i) => <li key={p.src} className="m-0 list-none lg:min-w-0 lg:flex-1 lg:transition-[flex-grow] lg:duration-700 lg:ease-[cubic-bezier(.22,.8,.24,1)] lg:hover:grow-3 lg:focus-within:grow-3 motion-reduce:lg:transition-none">
        <a href={ig} target="_blank" rel="noopener noreferrer" aria-label={`Photo ${i + 1} of ${PHOTOS.length}. Open ${handle} on Instagram (opens in a new tab)`} className="group relative block overflow-hidden rounded-2xl bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:rounded-3xl lg:h-full">
          <div className="relative aspect-[3/4] w-full lg:aspect-auto lg:h-full">
            <Image src={p.src} alt={p.alt} fill sizes="(max-width:1024px) 50vw, 45vw" className="object-cover object-center transition-transform duration-700 group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
          </div>
          {/* Small Instagram badge, always visible so touch screens can tell the photo is a link. */}
          <span aria-hidden="true" className="absolute right-2.5 top-2.5 inline-flex size-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-0 group-focus-visible:opacity-0"><InstagramGlyph size={16} /></span>
          {/* Hover and keyboard focus: a feed-style overlay. */}
          <span aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/25 text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none">
            <InstagramGlyph size={30} />
            <span className="font-display text-xs uppercase tracking-[.18em]">View on Instagram</span>
          </span>
        </a>
      </li>)}
    </ul>
   </div>
  </section>
}

export default BrandGallery
