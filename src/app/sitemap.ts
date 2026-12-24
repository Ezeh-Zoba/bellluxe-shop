import type { MetadataRoute } from 'next'
import { getStore } from '@/lib/store-data'
import { absoluteUrl } from '@/lib/seo'

// Rebuilt on every request (not prerendered at build time) so new or retired products and collections appear without
// a redeploy. Next caches sitemap.ts like a route handler, and it is not tied to revalidatePath('/', 'layout') in a
// documented way, so we opt out of caching instead of guessing. The cost is one catalogue read per crawl.
export const dynamic = 'force-dynamic'

// Indexable fixed pages. Left out on purpose: /cart, /wishlist, /checkout, /order-confirmation, /track-order,
// /login, /signup, /forgot-password, /account/*, /admin, /dev/*, /api/*.
const PAGES = ['/shop', '/archive', '/collections', '/lookbook', '/about', '/contact', '/faq', '/shipping-returns', '/size-guide', '/reviews', '/privacy', '/terms', '/cookies']

const toDate = (iso?: string) => {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d : undefined
}
const latest = (dates: (Date | undefined)[]) => dates.reduce<Date | undefined>((a, b) => (b && (!a || b > a) ? b : a), undefined)

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products, edits } = await getStore()
  // Archived pieces stay reachable but are not listed individually: they are sold out, so they are covered by /archive.
  const live = products.filter(p => p.availability === 'available')
  const modified = (slug: string) => latest(live.filter(p => p.collection === slug).map(p => toDate(p.date)))
  return [
    { url: absoluteUrl('/'), lastModified: latest(live.map(p => toDate(p.date))) },
    ...PAGES.map(path => ({ url: absoluteUrl(path) })),
    ...edits.map(e => ({ url: absoluteUrl(`/collections/${e.slug}`), lastModified: modified(e.slug) })),
    ...live.map(p => ({ url: absoluteUrl(`/shop/${p.slug}`), lastModified: toDate(p.date) })),
  ]
}
