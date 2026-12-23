// Campaign photo gallery, shown on the home page and the About page.
// The photos live in public/brand (gallery-1..4.jpg). Replace the files, or edit PHOTOS, to change them.
// No hooks, so it works in server and client components alike.
import Image from 'next/image'
import Link from 'next/link'
import { kicker, outline, pageWidth } from '@/components/ui'

const PHOTOS = [
  { src: '/brand/gallery-1.jpg', alt: 'A couple in black and white Belluxe rugby tops leaning on a wooden fence beside a white horse.' },
  { src: '/brand/gallery-2.jpg', alt: 'A woman in sunglasses, a Belluxe striped rugby top and a white skirt stands close to a white horse.' },
  { src: '/brand/gallery-3.jpg', alt: 'A man in a Belluxe rugby top stands behind a woman seated on a wooden step in white boots, with two white horses and green hills behind them.' },
  { src: '/brand/gallery-4.jpg', alt: 'A woman in a Belluxe striped rugby top rests on a wooden stool beside a cream horse, with vineyards behind.' },
]

export function BrandGallery({ id, eyebrow = 'The Gallery', title = 'In the field', text = 'Stripes, open country and white horses. Stills from the Belluxe Studios shoot.', cta = true }: {
  id?: string
  eyebrow?: string
  title?: string
  text?: string
  /** Show the "Shop the collection" button. */
  cta?: boolean
}) {
  return <section id={id} aria-labelledby={`${id ?? 'brand-gallery'}-title`} className={`${pageWidth} py-16 sm:py-24`}>
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
      <div className="max-w-xl">
        <p className={`${kicker} text-muted`}>{eyebrow}</p>
        <h2 id={`${id ?? 'brand-gallery'}-title`} className="mt-3 font-editorial text-4xl leading-[1] sm:text-6xl">{title}</h2>
        <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">{text}</p>
      </div>
      {cta && <Link href="/shop" className={outline}>Shop the collection</Link>}
    </div>
    {/* Two columns on phones, four on large screens with the 2nd and 4th photos dropped a little for an editorial feel. */}
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-5 lg:pb-10">
      {PHOTOS.map((p, i) => <li key={p.src} className={`m-0 list-none ${i % 2 === 1 ? 'lg:translate-y-10' : ''}`}>
        <figure className="m-0 overflow-hidden rounded-2xl bg-panel sm:rounded-3xl">
          <div className="relative aspect-[3/4] w-full">
            <Image src={p.src} alt={p.alt} fill sizes="(max-width:1024px) 50vw, 25vw" className="object-cover object-center transition-transform duration-700 hover:scale-105 motion-reduce:transition-none motion-reduce:hover:scale-100" />
          </div>
        </figure>
      </li>)}
    </ul>
  </section>
}

export default BrandGallery
