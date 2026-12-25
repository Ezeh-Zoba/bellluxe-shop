// Technical SEO helpers: the site URL, the indexing switch, page metadata builders and JSON-LD builders.
// Server-only (it reads store settings through the service layer). Everything here derives from real data: no
// invented ratings, reviews, prices or availability. See docs/seo.md.
import type { Metadata } from 'next'
import { CONTACT_EMAIL, TIKTOK_URL } from '@/lib/brand-contact'
import { isSoldOut } from '@/components/stock'
import { siteConfig } from './site-config'
import { getDb } from './services'
import type { Campaign, Photo, Product } from './types'

export const SITE_NAME = 'Belluxe Studios'
export const SITE_TAGLINE = 'Knowledge Is Power'
const BRAND_IMAGE = '/brand/logo-original.jpg' // 512x640, the only brand artwork; replace with a 1200x630 share image

/**
 * THE LAUNCH SWITCH. The site stays out of search engines while `allowSearchIndexing` is `false` in src/lib/site-config.ts.
 * robots.txt, the root metadata and the legal pages all read this one flag, so flipping it to `true` at launch makes
 * the whole site indexable with no other code change.
 */
export const indexingAllowed: boolean = siteConfig.allowSearchIndexing

/** Robots metadata for the root layout: noindex while the switch is off, otherwise left to the defaults. */
export const rootRobots: Metadata['robots'] = indexingAllowed ? undefined : { index: false, follow: false }

const isLocal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(url)

/**
 * The public origin, without a trailing slash. NEXT_PUBLIC_SITE_URL wins. next.config.ts defaults that variable to
 * http://localhost:3000 when it is unset, so a localhost value on Vercel is treated as "not configured" and we fall
 * back to the Vercel-provided hostnames (production domain first, then the deployment URL) rather than ever
 * publishing localhost in a canonical or sitemap.
 */
export function siteUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '')
  if (configured && !(isLocal(configured) && process.env.VERCEL)) return configured
  const host = process.env.VERCEL_ENV === 'production' ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL
  if (host) return `https://${host.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
  return configured || 'http://localhost:3000'
}

/** Absolute URL for a site path (`/shop/x`) or an already absolute URL. */
export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl
  return `${siteUrl()}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`
}

const squash = (text: string) => text.replace(/\s+/g, ' ').trim()

/** Cut at a word boundary so a generated description never ends mid-word. */
export function clip(text: string, max = 160): string {
  const t = squash(text)
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 40)).replace(/[,.;:\s-]+$/, '')}…`
}

const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)

// ---- page copy -------------------------------------------------------------------------------------------------

/** Titles and descriptions for the fixed storefront routes of [...store]/page.tsx. Titles get " | Belluxe Studios" from the root template. */
export const STATIC_PAGES: Record<string, { title: string; description: string; noindex?: boolean }> = {
  shop: { title: 'Shop', description: 'Shop the current Belluxe Studios edit: contemporary streetwear, shirts, tees and headwear. Prices in naira, with delivery across Nigeria.' },
  archive: { title: 'The Archive', description: 'Past pieces from Belluxe Studios that are no longer available. Browse the archive and see what the studio has made.' },
  collections: { title: 'Collections', description: 'Campaigns and curated selections from Belluxe Studios. Explore each collection and shop the pieces in it.' },
  lookbook: { title: 'Lookbook', description: 'The Belluxe Studios lookbook: outfits styled from the collection, with every piece one tap from your bag.' },
  about: { title: 'About the studio', description: 'Belluxe Studios is a digital showroom rooted in contemporary streetwear and the belief that knowledge is power. Est. 2020.' },
  contact: { title: 'Contact', description: 'Get in touch with Belluxe Studios about an order, sizing, a collaboration or anything else.' },
  faq: { title: 'FAQs', description: 'Answers to common questions about ordering, delivery, payment, sizing and returns at Belluxe Studios.' },
  'shipping-returns': { title: 'Shipping and returns', description: 'Delivery costs and times, and how returns and exchanges work at Belluxe Studios.' },
  'size-guide': { title: 'Size guide', description: 'Find your size: measurements and fit notes for Belluxe Studios shirts, tees and headwear.' },
  reviews: { title: 'Customer reviews', description: 'What customers say about Belluxe Studios pieces.' },
  wishlist: { title: 'Wishlist', description: 'Your saved Belluxe Studios pieces.', noindex: true },
  cart: { title: 'Shopping bag', description: 'Your Belluxe Studios shopping bag.', noindex: true },
}

export const HOME_TITLE = `${SITE_NAME} | Contemporary Streetwear, ${SITE_TAGLINE}`
export const HOME_DESCRIPTION =
  'Belluxe Studios by Olamibells: contemporary streetwear rooted in the belief that knowledge is power. Shop shirts, tees and headwear, priced in naira with delivery across Nigeria.'

/** Display name of a product for titles: the name plus its edition reference, so two pieces with one name stay distinct. */
export const productTitle = (p: Pick<Product, 'name' | 'reference'>) => (p.reference ? `${p.name} (${p.reference})` : p.name)

/** The owner's description, or a short factual one built only from fields that exist on the product. */
export function productDescription(p: Product, collection?: Pick<Campaign, 'title'> | null): string {
  if (p.description?.trim()) return clip(p.description, 300)
  const kind = p.categories.length ? `${list(p.categories.map(c => c.toLowerCase()))} from ${SITE_NAME}` : `a piece from ${SITE_NAME}`
  const parts = [`${productTitle(p)}: ${kind}${collection ? `, part of the ${collection.title} collection` : ''}.`]
  if (p.fit) parts.push(`Fit: ${p.fit.toLowerCase()}.`)
  if (p.fabric) parts.push(`Fabric: ${p.fabric.toLowerCase()}.`)
  parts.push(p.availability === 'available' ? 'Priced in naira, with delivery across Nigeria.' : 'This piece is in the archive and is no longer available.')
  return clip(parts.join(' '), 200)
}

export const collectionDescription = (e: Pick<Campaign, 'title' | 'description'>) =>
  e.description?.trim() ? clip(e.description, 300) : `Shop the ${e.title} collection from ${SITE_NAME}.`

// ---- metadata builders -----------------------------------------------------------------------------------------

type Img = { url: string; alt?: string }

/** Open Graph / Twitter image: the given photo, else the brand image. All absolute. */
export function shareImages(photos?: (Photo | null | undefined)[]): Img[] {
  const real = (photos ?? []).filter((p): p is Photo => !!p?.url).map(p => ({ url: absoluteUrl(p.url), alt: p.alt || undefined }))
  if (real.length) return real.slice(0, 4)
  return [{ url: absoluteUrl(BRAND_IMAGE), alt: `${SITE_NAME} logo` }]
}

/**
 * Title, description, canonical, Open Graph and Twitter for one indexable page. `title` is the short page title
 * (the root template adds " | Belluxe Studios"). Robots are left to the root layout so the launch switch applies.
 * Child `openGraph`/`twitter` objects replace the layout's wholesale in Next, so they are always set in full here.
 */
export function pageMetadata(o: { title: string; description: string; path: string; photos?: (Photo | null | undefined)[]; noindex?: boolean; absoluteTitle?: boolean }): Metadata {
  const images = shareImages(o.photos)
  const full = o.absoluteTitle ? o.title : `${o.title} | ${SITE_NAME}`
  return {
    title: o.absoluteTitle ? { absolute: o.title } : o.title,
    description: o.description,
    alternates: { canonical: o.path },
    ...(o.noindex ? { robots: { index: false, follow: false } } : {}),
    // Products use og:type=website too: Next's openGraph.type union has no 'product' (it throws "Invalid OpenGraph type"),
    // and `other` would emit name= instead of property=. The Product JSON-LD carries the product semantics.
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      locale: 'en_NG',
      title: full,
      description: o.description,
      url: o.path,
      images,
    },
    twitter: { card: 'summary_large_image', title: full, description: o.description, images: images.map(i => i.url) },
  }
}

// ---- JSON-LD builders ------------------------------------------------------------------------------------------

type Json = Record<string, unknown>

/** Organization + WebSite for the root layout. Only real contact data from the store settings is used. */
export async function siteJsonLd(): Promise<Json[]> {
  let email: string | undefined
  let instagram: string | undefined
  try {
    const s = await (await getDb()).getSettings()
    email = s.supportEmail || undefined
    instagram = s.instagramUrl || undefined
  } catch {
    // settings unavailable: publish the schema without optional fields
  }
  const org: Json = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${siteUrl()}/#organization`,
    name: SITE_NAME,
    alternateName: 'Bellsluxury',
    url: absoluteUrl('/'),
    logo: absoluteUrl('/brand/icon-512.png'),
    foundingDate: '2020',
    sameAs: [...(instagram ? [instagram] : []), TIKTOK_URL],
    contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer support', email: email || CONTACT_EMAIL }],
  }
  const site: Json = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${siteUrl()}/#website`,
    name: SITE_NAME,
    url: absoluteUrl('/'),
    inLanguage: 'en',
    publisher: { '@id': `${siteUrl()}/#organization` },
    // /shop reads ?q= and filters the catalogue, so this is a real search URL.
    potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${siteUrl()}/shop?q={search_term_string}` }, 'query-input': 'required name=search_term_string' },
  }
  return [org, site]
}

export function breadcrumbJsonLd(trail: { name: string; path: string }[]): Json {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: absoluteUrl(t.path) })),
  }
}

/** Product schema from the real product: real price, real stock state, no ratings or reviews. */
export function productJsonLd(p: Product, collection?: Pick<Campaign, 'title'> | null, ordersPaused = false): Json {
  const photos = p.photos.length ? p.photos : p.variants.flatMap(v => v.photos)
  const image = [...new Set(photos.map(ph => absoluteUrl(ph.url)))]
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: productTitle(p),
    ...(image.length ? { image } : {}),
    description: productDescription(p, collection),
    sku: p.slug,
    ...(p.reference ? { mpn: p.reference } : {}),
    brand: { '@type': 'Brand', name: SITE_NAME },
    ...(p.categories[0] ? { category: p.categories[0] } : {}),
    url: absoluteUrl(`/shop/${p.slug}`),
    // No offer while orders are paused: the page shows no price, so the structured data must not advertise one.
    ...(ordersPaused ? {} : { offers: {
      '@type': 'Offer',
      url: absoluteUrl(`/shop/${p.slug}`),
      priceCurrency: 'NGN',
      price: p.price,
      availability: isSoldOut(p) ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: SITE_NAME },
    } }),
  }
}

/** CollectionPage with an ItemList of the pieces currently available in that collection. */
export function collectionJsonLd(e: Campaign, products: Product[]): Json {
  const pieces = products.filter(p => p.collection === e.slug && p.availability === 'available')
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: e.title,
    description: collectionDescription(e),
    url: absoluteUrl(`/collections/${e.slug}`),
    ...(e.image ? { image: absoluteUrl(e.image.url) } : {}),
    isPartOf: { '@id': `${siteUrl()}/#website` },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: pieces.length,
      itemListElement: pieces.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: absoluteUrl(`/shop/${p.slug}`), name: productTitle(p) })),
    },
  }
}
