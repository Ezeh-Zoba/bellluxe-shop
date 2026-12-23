// The Belluxe logo. Both files are cut from the logo image supplied for now (public/brand/logo-original.jpg):
// the navy ship's-wheel mark and the full lockup, on a transparent background.
// When the proper SVG arrives, replace the two <Image> sources below (or swap in an inline <svg>) and nothing else changes.
// In the dark theme the navy is inverted to a warm cream so it stays readable.
import Image from 'next/image'

const dark = '[[data-theme=dark]_&]:invert'

/** The wheel emblem on its own. Decorative when it sits next to the text wordmark, so it has no alt text by default. */
export function BrandMark({ className = 'size-10', alt = '' }: { className?: string; alt?: string }) {
  return <Image src="/brand/logo-mark.png" alt={alt} width={223} height={223} className={`${className} ${dark} shrink-0 object-contain`} />
}

/** The wheel with BELLUXE and the tagline underneath. */
export function BrandLockup({ className = 'w-48', priority = false }: { className?: string; priority?: boolean }) {
  return <Image src="/brand/logo-lockup.png" alt="Belluxe. Knowledge is power." width={299} height={328} priority={priority} className={`${className} ${dark} h-auto object-contain`} />
}
