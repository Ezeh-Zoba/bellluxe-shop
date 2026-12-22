import Link from 'next/link'
import { kicker, outline, pageWidth, plain, primary } from '@/components/ui'
import { getStorefrontData } from './_lib/data'
import Storefront from './storefront'

/**
 * Shown for every notFound() in the storefront: unknown URLs, retired products, and orders that are missing
 * or belong to somebody else (the order page deliberately gives the same answer for both).
 * It renders inside the normal storefront shell so the header, bag and footer stay available.
 */
export default async function NotFound() {
  const body = <section className={`${pageWidth} py-20 sm:py-28`}>
    <div className="mx-auto max-w-xl text-center">
      <p className={`${kicker} text-muted`}>Error 404</p>
      <h1 className="mt-4 font-editorial text-4xl sm:text-6xl">We couldn&rsquo;t find that page</h1>
      <p className="mt-4 text-muted" style={plain}>The link may be old, the piece may have moved to the archive, or the order may belong to a different account.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/shop" className={primary}>Shop the collection</Link>
        <Link href="/" className={outline}>Back to home</Link>
      </div>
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
