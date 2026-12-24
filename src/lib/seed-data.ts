// Local seed catalog (no backend). Sourced from https://bellsluxury.com/shop-3/.
// Anything not published on the original store is left empty on purpose
// (descriptions, sizes, fit, fabric, stock counts) so it can be filled in later.
// When Firebase is added, replace the readers in store-data.ts with Firestore queries.

import type { MarketPrices } from './pricing/markets'

export type Photo = { url: string; alt: string }
export type Variant = { color?: string; source?: string; photos: Photo[]; sizes: string[] }
export type Item = {
  slug: string
  name: string
  reference?: string
  /** The Nigerian price in whole naira (it predates markets, so it stays the NG price). */
  price: number
  previousPrice?: number | null
  /** Prices in other markets (US, CA, GB), each entered by an admin. No entry = not sold in that market. */
  markets?: MarketPrices
  availability: 'available' | 'archive'
  categories: string[]
  photos: Photo[]
  collection?: string
  source?: string
  description?: string
  fit?: string
  fabric?: string
  stock?: number | null
  featured: boolean
  fresh: boolean
  date: string
  variants: Variant[]
}
export type Campaign = {
  slug: string
  title: string
  eyebrow?: string
  description?: string
  image: Photo | null
  hero: boolean
}

// Product photos live in public/products (copied from the old store). To change one, replace the file.
const shot = (file: string, alt: string): Photo => ({ url: `/products/${file}`, alt })
const shop = (slug: string) => `https://bellsluxury.com/product/${slug}/`

const studioA = shot('belluxe-studios-1.jpg', 'Belluxe Studios shirt')
const studioB = shot('belluxe-studios-2.jpg', 'Belluxe Studios shirt, second edition')
const poloBlue = shot('rugby-polo-blue.jpg', 'BLX Stripe Rugby Polo, blue and cream')
const poloBlack = shot('rugby-polo-black.jpg', 'BLX Stripe Rugby Polo, black and white')
const bucket1 = shot('bucket-hat-1.jpg', 'Lightweight cotton bucket hat')
const bucket2 = shot('bucket-hat-2.jpg', 'Lightweight cotton bucket hat, alternate view')
const snap1 = shot('snapback-1.jpg', 'Snapback hat')
const snap2 = shot('snapback-2.jpg', 'Snapback hat, alternate view')
const cap = shot('ball-cap.jpg', 'Panel ball cap')
const dculture = shot('d-culture.jpg', "D' Culture shirt")
const evolution = shot('evolution-ii.jpg', 'Evolution II shirt')
const nsow = shot('nsow.jpg', 'NSOW shirt')
const salvation = shot('salvation.jpg', 'Salvation shirt')

const base = { featured: false, fresh: false, stock: null, sizes: [] as string[] }
const one = (p: Photo[], source: string, color?: string): Variant => ({ color, source, photos: p, sizes: [] })

export const SIZES = ['S', 'M', 'L', 'XL', 'XXL']

const catalog: Item[] = [
  {
    slug: 'belluxe-studios', name: 'BELLUXE STUDIOS', reference: 'Edition 01', price: 119.99, availability: 'available',
    categories: ['Shirts', 'Tees'], photos: [studioA], collection: 'studio-essentials', source: shop('belluxe-studios'),
    featured: true, fresh: false, stock: null, date: '2026-01-02', variants: [one([studioA], shop('belluxe-studios'))],
  },
  {
    slug: 'belluxe-studios-2', name: 'BELLUXE STUDIOS', reference: 'Edition 02', price: 109.99, availability: 'available',
    categories: ['Shirts', 'Tees', 'Casual'], photos: [studioB], collection: 'studio-essentials', source: shop('belluxe-studios-2'),
    featured: true, fresh: true, stock: null, date: '2026-12-10', variants: [one([studioB], shop('belluxe-studios-2'))],
  },
  {
    // Two store listings merged into one parent product with two colorways.
    slug: 'blx-stripe-rugby-polo', name: 'BLX STRIPE RUGBY POLO', price: 129.99, availability: 'available',
    categories: ['Shirts', 'Tees'], photos: [poloBlue], collection: 'studio-essentials', source: shop('blx-stripe-rugby-polo'),
    description: 'A structured, contrasting collar. A buttoned placket. Wide horizontal stripes. A heavier cotton jersey fabric. A relaxed, slightly oversized fit.',
    fit: 'Relaxed, slightly oversized', fabric: 'Heavier cotton jersey',
    featured: true, fresh: true, stock: null, date: '2026-12-12',
    variants: [one([poloBlue], shop('blx-stripe-rugby-polo'), 'Blue & Cream'), one([poloBlack], shop('blx-stripe-rugby-polo-2'), 'Black & White')],
  },
  {
    slug: 'lightweight-cotton-bucket-hat', name: 'LIGHTWEIGHT COTTON BUCKET HAT', price: 40, availability: 'available',
    categories: ['Accessories'], photos: [bucket1, bucket2], collection: 'headwear', source: shop('lightweight-cotton-bucket-hat'),
    featured: true, fresh: false, stock: null, date: '2026-01-05', variants: [one([bucket1, bucket2], shop('lightweight-cotton-bucket-hat'))],
  },
  {
    slug: 'snapback-hat', name: 'SNAPBACK HAT', price: 55, availability: 'available',
    categories: ['Accessories'], photos: [snap1, snap2], collection: 'headwear', source: shop('snapback-hat'),
    featured: true, fresh: false, stock: null, date: '2026-01-06', variants: [one([snap1, snap2], shop('snapback-hat'))],
  },
  // ---- Archive (sold out) ----
  { ...base, slug: 'd-culture', name: "D' CULTURE", price: 109.99, availability: 'archive', categories: ['Shirts', 'Tees'], photos: [dculture], collection: 'studio-essentials', source: shop('d-culture'), stock: 0, date: '2026-01-01', variants: [one([dculture], shop('d-culture'))] },
  { ...base, slug: 'evolution-ii', name: 'EVOLUTION II', price: 109.99, availability: 'archive', categories: ['Shirts', 'Tees'], photos: [evolution], collection: 'studio-essentials', source: shop('evolution-ii-black'), stock: 0, date: '2026-01-01', variants: [one([evolution], shop('evolution-ii-black'))] },
  { ...base, slug: 'nsow', name: 'NSOW', price: 120, availability: 'archive', categories: ['Shirts', 'Tees'], photos: [nsow], collection: 'studio-essentials', source: shop('nsow-black'), stock: 0, date: '2026-01-01', variants: [one([nsow], shop('nsow-black'))] },
  { ...base, slug: 'salvation', name: 'SALVATION', price: 120, availability: 'archive', categories: ['Shirts', 'Tees'], photos: [salvation], collection: 'studio-essentials', source: shop('salvation'), stock: 0, date: '2026-01-01', variants: [one([salvation], shop('salvation'))] },
  { ...base, slug: 'panel-ball-cap', name: 'PANEL BALL CAP', price: 45, previousPrice: 60, availability: 'archive', categories: ['Accessories'], photos: [cap], collection: 'headwear', source: shop('panel-ball-cap'), stock: 0, date: '2026-01-01', variants: [one([cap], shop('panel-ball-cap'))] },
]

// Clothing gets the full size run; accessories are one-size (no picker).
export const products: Item[] = catalog.map(p => ({
  ...p,
  variants: p.variants.map(v => ({ ...v, sizes: p.categories.includes('Accessories') ? [] : SIZES })),
}))

// Placeholder collections (editable). Campaign imagery reuses product photography.
export const edits: Campaign[] = [
  { slug: 'studio-essentials', title: 'Studio Essentials', eyebrow: 'Belluxe Studios / Campaign 01', description: 'Shirts, tees and rugby polos from the studio.', image: studioA, hero: true },
  { slug: 'headwear', title: 'Headwear', eyebrow: 'Belluxe Studios / Headwear', description: 'Bucket hats, snapbacks and caps.', image: snap1, hero: true },
]
