import Link from 'next/link'
import { inputClass, kicker, pageWidth, plain, primary } from '@/components/ui'
import { getStorefrontData } from './_lib/data'
import Storefront from './storefront'

/**
 * Shown for every notFound() in the storefront: unknown URLs, retired products, and orders that are missing
 * or belong to somebody else (the order page deliberately gives the same answer for both).
 * It renders inside the normal storefront shell so the header, bag and footer stay available.
 */
export default async function NotFound() {
  const body = <section className={`${pageWidth} py-12 sm:py-20`}>
    <div className="mx-auto max-w-xl text-center">
      <p className={`${kicker} text-muted`}>Error 404</p>
      <h1 className="mt-4 font-editorial text-4xl sm:text-6xl">We couldn&rsquo;t find that page</h1>
      <p className="mt-4 text-muted" style={plain}>The link may be old, the piece may have moved to the archive, or the order may belong to a different account.</p>
      {/* A plain GET form: /shop reads ?q= and shows the matching pieces. */}
      <form action="/shop" method="get" role="search" className="mx-auto mt-7 flex max-w-md gap-2">
        <label htmlFor="nf-search" className="sr-only">Search the shop</label>
        <input id="nf-search" type="search" name="q" placeholder="Search the shop" autoComplete="off" className={`${inputClass} min-h-12 rounded-full px-5`} />
        <button type="submit" className={`${primary} shrink-0 px-5`}>Search</button>
      </form>
      <ul className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-2 text-sm" style={plain}>
        {[['/shop', 'Shop'], ['/collections', 'Collections'], ['/lookbook', 'Lookbook'], ['/track-order', 'Track an order']].map(([href, label]) => <li key={href}><Link href={href} className="flex min-h-12 items-center justify-center rounded-full border border-line px-4 hover:bg-panel">{label}</Link></li>)}
      </ul>
      <p className="mt-6 text-sm text-muted" style={plain}><Link href="/" className="underline underline-offset-4 hover:text-ink">Back to home</Link></p>
    </div>
  </section>
  try {
    const data = await getStorefrontData()
    return <Storefront {...data} route="not-found">{body}</Storefront>
  } catch (err) {
    // The 404 page must never fail itself: if the catalog cannot be read, show the message without the shell.
    console.error('[not-found] could not load the storefront shell', err)
    return <main id="main" className="min-h-[60vh]">{body}</main>
  }
}
