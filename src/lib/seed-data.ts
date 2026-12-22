// Local seed catalog (no backend). Sourced from https://bellsluxury.com/shop-3/.
// Anything not published on the original store is left empty on purpose
// (descriptions, sizes, fit, fabric, stock counts) so it can be filled in later.
// When Firebase is added, replace the readers in store-data.ts with Firestore queries.

export type Photo = { url: string; alt: string }
export type Variant = { color?: string; source?: string; photos: Photo[]; sizes: string[] }
export type Item = {
  slug: string
  name: string
  reference?: string
  price: number
  previousPrice?: number | null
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

const U = 'https://bellsluxury.com/wp-content/uploads'
const shot = (path: string, alt: string): Photo => ({ url: `${U}/${path}`, alt })
const shop = (slug: string) => `https://bellsluxury.com/product/${slug}/`

const studioA = shot('2026/01/030d805c-6a8f-407e-b823-4001a63c1570.jpeg', 'Belluxe Studios shirt')
const studioB = shot('2026/12/img_1146.jpeg', 'Belluxe Studios shirt, second edition')
const poloBlue = shot('2026/12/4ad473a2-9e99-4a79-bcb0-bcb32cd7ab5d.jpeg', 'BLX Stripe Rugby Polo, blue and cream')
const poloBlack = shot('2026/12/191e1815-2b45-4b37-962d-eb8fb2cd876d-1.png', 'BLX Stripe Rugby Polo, black and white')
const bucket1 = shot('2026/01/img_2774-scaled.jpeg', 'Lightweight cotton bucket hat')
const bucket2 = shot('2026/01/img_2775-scaled.jpeg', 'Lightweight cotton bucket hat, alternate view')
const snap1 = shot('2026/01/img_2777-2-scaled.jpeg', 'Snapback hat')
const snap2 = shot('2026/01/img_2778-scaled.jpeg', 'Snapback hat, alternate view')
const cap = shot('2026/01/img_2776-scaled.jpeg', 'Panel ball cap')
const dculture = shot('2026/01/00b965fb-12b9-4ace-a357-879e80956555.jpeg', "D' Culture shirt")
const evolution = shot('2026/01/bdb4bc19-77c7-46eb-8e65-22f6182c49fd-1.jpeg', 'Evolution II shirt')
const nsow = shot('2026/01/13c648a7-266b-4306-9f63-5aee8b0dc29d-1.jpeg', 'NSOW shirt')
const salvation = shot('2026/01/adb4fc4b-7c90-4161-9995-e969bb2fd341.jpeg', 'Salvation shirt')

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
