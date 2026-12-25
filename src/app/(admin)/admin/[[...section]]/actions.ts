'use server'

// Admin mutations: catalogue, stock, collections, orders, settings, sign-out.
// Server actions are public POST endpoints, so every one of them starts by re-checking the admin session,
// reads its input as `unknown`, validates and allow-lists every field, and returns a small serialisable result.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getAuth, getDb, getStorage, type Db } from '@/lib/services'
import { notifyRestock } from '@/lib/domain'
import { setOrderStatus } from '@/lib/domain/orders'
import { formatPickupHours, TIME } from '@/lib/pickup'
import type { Campaign, Look, OrderStatus, Photo, PickupSchedule, Product, StoreSettings } from '@/lib/types'
import { requireAdminSession } from '../../_lib/guard'
import { ORDER_STATUSES, slugify, type ActionResult } from '../../_lib/shared'
import { readImage } from '../../_lib/upload'
import { Check, clean, fail, failMsg, isRecord, type Fields } from '../../_lib/validate'
import { cleanInstagramUrl, isInstagramUrl, parseVideoUrl } from '@/lib/video-embed'
import { mergeMarketPrices, parseMarketPrices, parseMarketsInput, pricedMarkets } from '@/lib/pricing/parse'
import { normalizeMarkets } from '@/lib/pricing/markets'

type Variant = Product['variants'][number]

/** The storefront is statically generated, so anything shoppers can see must be revalidated after a write. */
const refreshStorefront = () => revalidatePath('/', 'layout')
const firstError = (c: Check) => Object.values(c.errors)[0] ?? 'Check the value and try again.'

/* ============================== session ============================== */
export async function signOutAction(): Promise<void> {
  const auth = await getAuth()
  await auth.signOut()
  redirect('/login')
}

/* ============================== image upload ============================== */
/**
 * Stores ONE image sent as FormData (`file`) and returns its URL. The client calls this once per file, so each file
 * gets its own progress and error. Validated here by size, declared type and magic bytes; the storage adapter
 * (mock: local files, live: Firebase Storage) decides where it goes.
 */
export async function uploadImageAction(formData: unknown): Promise<ActionResult<{ url: string }>> {
  await requireAdminSession()
  const body = formData as { get?: (k: string) => unknown } | null
  if (!body || typeof body.get !== 'function') return failMsg('Choose an image to upload.')
  const read = await readImage(body.get('file'))
  if (!read.ok) return failMsg(read.error)
  try {
    const { url } = await (await getStorage()).put(read.image)
    return { ok: true, url }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('The image could not be stored. Please try again.')
  }
}

/* ============================== products ============================== */
type ParsedProduct = Omit<Product, 'date' | 'source' | 'stock'> & { stock: number | null }

function parsePhotos(c: Check, key: string, raw: unknown, fallbackAlt: string): Photo[] {
  if (raw == null) return []
  if (!Array.isArray(raw)) { c.fail(key, 'Photos must be a list.'); return [] }
  if (raw.length > 12) c.fail(key, 'Add at most 12 photos.')
  const out: Photo[] = []
  raw.slice(0, 12).forEach((r, i) => {
    const row = isRecord(r) ? r : {}
    const url = c.url(`${key}.${i}.url`, row.url, { label: 'Photo link' })
    const alt = c.str(`${key}.${i}.alt`, row.alt, { label: 'Alt text', max: 200 })
    if (url) out.push({ url, alt: alt || fallbackAlt })
  })
  return out
}

function parseSizes(c: Check, key: string, raw: unknown): string[] {
  if (raw == null) return []
  if (!Array.isArray(raw)) { c.fail(key, 'Sizes must be a list.'); return [] }
  const out: string[] = []
  for (const s of raw.slice(0, 20)) {
    const v = c.str(key, s, { label: 'Size', max: 10 })
    if (v && !out.some(x => x.toLowerCase() === v.toLowerCase())) out.push(v)
  }
  return out
}

/** `existingSlug` is set when editing: the slug (and so the product link) never changes after creation. */
async function parseProduct(raw: unknown, db: Db, existingSlug: string | null): Promise<{ ok: true; value: ParsedProduct } | { ok: false; errors: Fields }> {
  const c = new Check()
  const v = isRecord(raw) ? raw : {}
  const name = c.str('name', v.name, { label: 'Name', max: 120, required: true })
  let slug = existingSlug ?? ''
  if (!existingSlug) {
    slug = slugify(typeof v.slug === 'string' && v.slug.trim() ? v.slug : name)
    if (!slug && name) c.fail('slug', 'Use letters or numbers so a product link can be created.')
  }
  const reference = c.str('reference', v.reference, { label: 'Reference', max: 60 })
  const price = c.whole('price', v.price, { label: 'Price', min: 1, max: 100_000_000, required: true })
  const previous = c.whole('previousPrice', v.previousPrice, { label: 'Previous price', min: 1, max: 100_000_000 })
  if (price !== null && previous !== null && previous <= price) c.fail('previousPrice', 'The previous price must be higher than the current price.')
  const availability = c.oneOf('availability', v.availability, ['available', 'archive'] as const, 'availability') ?? 'available'

  const categories: string[] = []
  if (!Array.isArray(v.categories)) c.fail('categories', 'Choose at least one category.')
  else {
    for (const x of v.categories.slice(0, 20)) {
      const s = c.str('categories', x, { label: 'Category', max: 40 })
      if (s && !categories.some(k => k.toLowerCase() === s.toLowerCase())) categories.push(s)
    }
    if (categories.length === 0) c.fail('categories', 'Choose at least one category.')
    if (categories.length > 8) c.fail('categories', 'Choose at most 8 categories.')
  }

  const collection = c.str('collection', v.collection, { label: 'Collection', max: 100 })
  if (collection && !(await db.listCampaigns()).some(k => k.slug === collection)) c.fail('collection', 'That collection no longer exists.')
  const description = c.str('description', v.description, { label: 'Description', max: 2000 })
  const fit = c.str('fit', v.fit, { label: 'Fit', max: 120 })
  const fabric = c.str('fabric', v.fabric, { label: 'Fabric', max: 120 })

  const photos = parsePhotos(c, 'photos', v.photos, name)
  const rawVariants = Array.isArray(v.variants) ? v.variants : []
  if (rawVariants.length > 12) c.fail('variants', 'Add at most 12 colours.')
  const variants: Variant[] = []
  const seen = new Set<string>()
  rawVariants.slice(0, 12).forEach((rv, i) => {
    const row = isRecord(rv) ? rv : {}
    const color = c.str(`variants.${i}.color`, row.color, { label: 'Colour', max: 40 })
    if (rawVariants.length > 1 && !color) c.fail(`variants.${i}.color`, 'Name this colour so shoppers can tell the options apart.')
    if (color) { const k = color.toLowerCase(); if (seen.has(k)) c.fail(`variants.${i}.color`, 'Each colour needs a different name.'); seen.add(k) }
    const vp = parsePhotos(c, `variants.${i}.photos`, row.photos, `${name} ${color}`.trim())
    const source = c.url(`variants.${i}.source`, row.source, { label: 'Source link', max: 300 })
    variants.push(clean({ color: color || undefined, source: source || undefined, photos: vp.length ? vp : photos, sizes: parseSizes(c, `variants.${i}.sizes`, row.sizes) }))
  })
  // A product always has at least one variant: the storefront reads its photos and sizes from there.
  if (variants.length === 0) variants.push({ photos, sizes: [] })

  // Prices in the other markets. Absent from the input = leave what is saved untouched (see assemble).
  let markets: Product['markets']
  if (v.markets !== undefined) {
    const parsedMarkets = parseMarketPrices(v.markets, pricedMarkets(normalizeMarkets((await db.getSettings()).markets)))
    for (const [key, message] of Object.entries(parsedMarkets.errors)) c.fail(key, message)
    markets = parsedMarkets.value
  }

  const stock = existingSlug ? null : c.whole('stock', v.stock, { label: 'Stock', min: 0, max: 1_000_000 })
  if (!c.ok || price === null) return { ok: false, errors: c.errors }
  return {
    ok: true,
    value: clean({
      slug, name, reference: reference || undefined, price, previousPrice: previous, availability, categories, photos,
      collection: collection || undefined, description: description || undefined, fit: fit || undefined, fabric: fabric || undefined,
      featured: c.bool(v.featured), fresh: c.bool(v.fresh), variants, stock, markets,
    }),
  }
}

function assemble(p: ParsedProduct, base: { date: string; source?: string; stock?: number | null; markets?: Product['markets'] }): Product {
  // The form always sends its market prices; an input without them keeps the saved ones. An empty set clears them.
  const markets = p.markets === undefined ? base.markets : p.markets
  return clean({
    slug: p.slug, name: p.name, reference: p.reference, price: p.price, previousPrice: p.previousPrice, availability: p.availability,
    categories: p.categories, photos: p.photos, collection: p.collection, source: base.source, description: p.description,
    fit: p.fit, fabric: p.fabric, stock: base.stock, featured: p.featured, fresh: p.fresh, date: base.date, variants: p.variants,
    markets: markets && Object.keys(markets).length ? markets : undefined,
  })
}

export async function createProductAction(input: unknown): Promise<ActionResult<{ slug: string }>> {
  await requireAdminSession()
  const db = await getDb()
  try {
    const parsed = await parseProduct(input, db, null)
    if (!parsed.ok) return fail(parsed.errors)
    const p = parsed.value
    const clash = await db.getProduct(p.slug)
    if (clash) return fail({ slug: `The link “${p.slug}” is already used by “${clash.name}”. Choose another.` })
    await db.saveProduct(assemble(p, { date: new Date().toISOString().slice(0, 10), stock: p.stock }))
    refreshStorefront()
    return { ok: true, slug: p.slug }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the product. Please try again.')
  }
}

export async function updateProductAction(slug: unknown, input: unknown): Promise<ActionResult<{ slug: string }>> {
  await requireAdminSession()
  const db = await getDb()
  try {
    const existing = typeof slug === 'string' && slug ? await db.getProduct(slug) : null
    if (!existing) return failMsg('That product no longer exists. Refresh the page.')
    const parsed = await parseProduct(input, db, existing.slug)
    if (!parsed.ok) return fail(parsed.errors)
    // Stock, date and source come from the stored product, never from the form: an order may have
    // changed the stock while the form was open, and the Inventory page is where stock is edited.
    // Prices for countries the form could not show (a country the admin removed) stay stored, so adding it back restores them.
    const editable = pricedMarkets(normalizeMarkets((await db.getSettings()).markets))
    const value = parsed.value.markets === undefined ? parsed.value : { ...parsed.value, markets: mergeMarketPrices(existing.markets, parsed.value.markets, editable) ?? {} }
    await db.saveProduct(assemble(value, { date: existing.date, source: existing.source, stock: existing.stock, markets: existing.markets }))
    refreshStorefront()
    return { ok: true, slug: existing.slug }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the product. Please try again.')
  }
}

/** Quick toggles from the product list. Only these three fields can be changed this way. */
export async function patchProductAction(slug: unknown, patch: unknown): Promise<ActionResult> {
  await requireAdminSession()
  const c = new Check()
  const s = c.str('slug', slug, { label: 'Product', max: 100, required: true })
  const body = isRecord(patch) ? patch : {}
  const availability = body.availability === undefined ? undefined : c.oneOf('availability', body.availability, ['available', 'archive'] as const, 'availability')
  if (!c.ok) return failMsg(firstError(c))
  try {
    const db = await getDb()
    const p = await db.getProduct(s)
    if (!p) return failMsg('That product no longer exists. Refresh the page.')
    await db.saveProduct({
      ...p,
      featured: typeof body.featured === 'boolean' ? body.featured : p.featured,
      fresh: typeof body.fresh === 'boolean' ? body.fresh : p.fresh,
      availability: availability ?? p.availability,
    })
    refreshStorefront()
    return { ok: true }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not update the product. Please try again.')
  }
}

export async function deleteProductAction(slug: unknown): Promise<ActionResult> {
  await requireAdminSession()
  if (typeof slug !== 'string' || !slug) return failMsg('Choose a product to delete.')
  try {
    const db = await getDb()
    if (!(await db.getProduct(slug))) return { ok: true } // already gone
    await db.deleteProduct(slug)
    refreshStorefront()
    return { ok: true }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not delete the product. Please try again.')
  }
}

/* ============================== inventory ============================== */
/** Emails everyone waiting for this product. Never throws: a mail problem must not undo the stock change. */
async function notifyWaiting(slug: string): Promise<number> {
  try { return Math.max(0, await notifyRestock(slug)) } catch { return 0 }
}

/** Manual "email the people waiting" for a product that is in stock again (for example after an edit made elsewhere). */
export async function notifyWaitingAction(slug: unknown): Promise<ActionResult<{ notified: number }>> {
  await requireAdminSession()
  const c = new Check()
  const s = c.str('slug', slug, { label: 'Product', max: 100, required: true })
  if (!c.ok) return failMsg(firstError(c))
  try {
    const p = await (await getDb()).getProduct(s)
    if (!p) return failMsg('That product no longer exists. Refresh the page.')
    if (p.stock != null && p.stock <= 0) return failMsg('Add stock first, then notify the customers who are waiting.')
    return { ok: true, notified: await notifyWaiting(s) }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not notify the customers. Please try again.')
  }
}

/** Add or remove units. Atomic in the database, so it is safe while orders are being paid. */
export async function adjustStockAction(slug: unknown, delta: unknown): Promise<ActionResult<{ stock: number; notified: number }>> {
  await requireAdminSession()
  const c = new Check()
  const s = c.str('slug', slug, { label: 'Product', max: 100, required: true })
  const d = c.whole('delta', delta, { label: 'Change', min: -1_000_000, max: 1_000_000, required: true })
  if (!c.ok) return failMsg(firstError(c))
  if (!d) return failMsg('Enter a change other than zero.')
  try {
    const db = await getDb()
    if (!(await db.getProduct(s))) return failMsg('That product no longer exists. Refresh the page.')
    const stock = await db.adjustStock(s, d)
    if (stock === null) return failMsg('This product does not track stock yet. Start tracking it first.')
    refreshStorefront()
    // The count before this change, derived from the atomic result so a concurrent order cannot skew it.
    const notified = stock - d === 0 && stock > 0 ? await notifyWaiting(s) : 0
    return { ok: true, stock, notified }
  } catch (e) {
    if (e instanceof Error && e.message === 'INSUFFICIENT_STOCK') return failMsg('There are not enough units in stock to remove that many.')
    return failMsg('Could not update the stock. Please try again.')
  }
}

/**
 * Set the count to an exact number, or pass `null` to stop tracking stock.
 * For a tracked product this becomes an atomic adjustStock(difference); starting or stopping tracking
 * has to save the product, because adjustStock does nothing for untracked products.
 */
export async function setStockAction(slug: unknown, value: unknown): Promise<ActionResult<{ stock: number | null; notified: number }>> {
  await requireAdminSession()
  const c = new Check()
  const s = c.str('slug', slug, { label: 'Product', max: 100, required: true })
  const target = value === null ? null : c.whole('stock', value, { label: 'Stock', min: 0, max: 1_000_000, required: true })
  if (!c.ok) return failMsg(firstError(c))
  try {
    const db = await getDb()
    const p = await db.getProduct(s)
    if (!p) return failMsg('That product no longer exists. Refresh the page.')
    let wasZero = p.stock === 0
    if (target === null) {
      if (p.stock != null) await db.saveProduct({ ...p, stock: null })
    } else if (p.stock == null) {
      await db.saveProduct({ ...p, stock: target })
    } else if (target !== p.stock) {
      const after = await db.adjustStock(s, target - p.stock)
      if (after !== null) wasZero = after - (target - p.stock) === 0
    }
    refreshStorefront()
    const notified = wasZero && target !== null && target > 0 ? await notifyWaiting(s) : 0
    return { ok: true, stock: target, notified }
  } catch (e) {
    if (e instanceof Error && e.message === 'INSUFFICIENT_STOCK') return failMsg('The stock changed while you were editing. Refresh and try again.')
    return failMsg('Could not update the stock. Please try again.')
  }
}

/* ============================== collections ============================== */
function parseCollection(raw: unknown, existingSlug: string | null): { ok: true; slug: string; value: Omit<Campaign, 'slug'> } | { ok: false; errors: Fields } {
  const c = new Check()
  const v = isRecord(raw) ? raw : {}
  const title = c.str('title', v.title, { label: 'Title', max: 80, required: true })
  let slug = existingSlug ?? ''
  if (!existingSlug) {
    slug = slugify(typeof v.slug === 'string' && v.slug.trim() ? v.slug : title)
    if (!slug && title) c.fail('slug', 'Use letters or numbers so a link can be created.')
  }
  const eyebrow = c.str('eyebrow', v.eyebrow, { label: 'Eyebrow', max: 80 })
  const description = c.str('description', v.description, { label: 'Description', max: 500 })
  const imageUrl = c.url('imageUrl', v.imageUrl, { label: 'Image link' })
  const imageAlt = c.str('imageAlt', v.imageAlt, { label: 'Alt text', max: 200 })
  if (!c.ok) return { ok: false, errors: c.errors }
  return {
    ok: true, slug,
    value: clean({ title, eyebrow: eyebrow || undefined, description: description || undefined, image: imageUrl ? { url: imageUrl, alt: imageAlt || title } : null, hero: c.bool(v.hero) }),
  }
}

export async function createCollectionAction(input: unknown): Promise<ActionResult<{ slug: string }>> {
  await requireAdminSession()
  const parsed = parseCollection(input, null)
  if (!parsed.ok) return fail(parsed.errors)
  try {
    const db = await getDb()
    if ((await db.listCampaigns()).some(k => k.slug === parsed.slug)) return fail({ slug: `The link “${parsed.slug}” is already used by another collection.` })
    await db.saveCampaign({ slug: parsed.slug, ...parsed.value })
    refreshStorefront()
    return { ok: true, slug: parsed.slug }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the collection. Please try again.')
  }
}

export async function updateCollectionAction(slug: unknown, input: unknown): Promise<ActionResult<{ slug: string }>> {
  await requireAdminSession()
  try {
    const db = await getDb()
    const existing = typeof slug === 'string' ? (await db.listCampaigns()).find(k => k.slug === slug) : undefined
    if (!existing) return failMsg('That collection no longer exists. Refresh the page.')
    const parsed = parseCollection(input, existing.slug)
    if (!parsed.ok) return fail(parsed.errors)
    await db.saveCampaign({ slug: existing.slug, ...parsed.value })
    refreshStorefront()
    return { ok: true, slug: existing.slug }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the collection. Please try again.')
  }
}

/** Sets exactly which products belong to a collection. Products moved in leave any other collection (one each). */
export async function setCollectionProductsAction(slug: unknown, productSlugs: unknown): Promise<ActionResult<{ added: number; removed: number }>> {
  await requireAdminSession()
  if (typeof slug !== 'string' || !slug) return failMsg('Choose a collection.')
  if (!Array.isArray(productSlugs) || productSlugs.length > 500 || productSlugs.some(s => typeof s !== 'string')) return failMsg('Choose products from the list.')
  const wanted = new Set(productSlugs as string[])
  try {
    const db = await getDb()
    if (!(await db.listCampaigns()).some(k => k.slug === slug)) return failMsg('That collection no longer exists. Refresh the page.')
    let added = 0, removed = 0
    for (const p of await db.listProducts()) {
      const inNow = p.collection === slug, want = wanted.has(p.slug)
      if (inNow === want) continue
      const fresh = await db.getProduct(p.slug) // re-read so a concurrent stock change is not overwritten
      if (!fresh) continue
      await db.saveProduct(clean({ ...fresh, collection: want ? slug : undefined }))
      if (want) added++; else removed++
    }
    refreshStorefront()
    return { ok: true, added, removed }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not update the collection’s products. Please try again.')
  }
}

/** Products in the deleted collection stay in the catalogue; they just lose the collection. */
export async function deleteCollectionAction(slug: unknown): Promise<ActionResult<{ detached: number }>> {
  await requireAdminSession()
  if (typeof slug !== 'string' || !slug) return failMsg('Choose a collection to delete.')
  try {
    const db = await getDb()
    const members = (await db.listProducts()).filter(p => p.collection === slug)
    await db.deleteCampaign(slug)
    let detached = 0
    for (const m of members) {
      const fresh = await db.getProduct(m.slug) // re-read so a concurrent stock change is not overwritten
      if (fresh && fresh.collection === slug) { await db.saveProduct(clean({ ...fresh, collection: undefined })); detached++ }
    }
    refreshStorefront()
    return { ok: true, detached }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not delete the collection. Please try again.')
  }
}

/* ============================== lookbook ============================== */
/** A look is a named list of existing product slugs. Everything else (photos, prices, sizes, stock) is read from the catalogue. */
async function parseLook(raw: unknown, db: Db, existingSlug: string | null): Promise<{ ok: true; slug: string; value: Omit<Look, 'slug' | 'position'> } | { ok: false; errors: Fields }> {
  const c = new Check()
  const v = isRecord(raw) ? raw : {}
  const title = c.str('title', v.title, { label: 'Title', max: 80, required: true })
  let slug = existingSlug ?? ''
  if (!existingSlug) {
    slug = slugify(typeof v.slug === 'string' && v.slug.trim() ? v.slug : title)
    if (!slug && title) c.fail('slug', 'Use letters or numbers so a link can be created.')
  }
  const note = c.str('note', v.note, { label: 'Description', max: 300 })
  const imageUrl = c.url('imageUrl', v.imageUrl, { label: 'Image link' })
  const imageAlt = c.str('imageAlt', v.imageAlt, { label: 'Alt text', max: 200 })
  const products: string[] = []
  if (!Array.isArray(v.products)) c.fail('products', 'Choose at least two products.')
  else {
    for (const x of v.products.slice(0, 12)) if (typeof x === 'string' && !products.includes(x)) products.push(x)
    if (products.length < 2) c.fail('products', 'Choose at least two products to make a look.')
    else if (products.length > 8) c.fail('products', 'A look can have at most 8 products.')
    else {
      const known = new Set((await db.listProducts()).map(p => p.slug))
      const missing = products.filter(p => !known.has(p))
      if (missing.length) c.fail('products', 'One of the chosen products no longer exists. Refresh the page.')
    }
  }
  if (!c.ok) return { ok: false, errors: c.errors }
  return { ok: true, slug, value: clean({ title, note: note || undefined, image: imageUrl ? { url: imageUrl, alt: imageAlt || title } : null, products, published: c.bool(v.published) }) }
}

export async function createLookAction(input: unknown): Promise<ActionResult<{ slug: string }>> {
  await requireAdminSession()
  try {
    const db = await getDb()
    const parsed = await parseLook(input, db, null)
    if (!parsed.ok) return fail(parsed.errors)
    const existing = await db.listLooks()
    if (existing.some(l => l.slug === parsed.slug)) return fail({ slug: `The link “${parsed.slug}” is already used by another look.` })
    const position = existing.reduce((n, l) => Math.max(n, l.position), -1) + 1
    await db.saveLook({ slug: parsed.slug, position, ...parsed.value })
    refreshStorefront()
    return { ok: true, slug: parsed.slug }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the look. Please try again.')
  }
}

export async function updateLookAction(slug: unknown, input: unknown): Promise<ActionResult<{ slug: string }>> {
  await requireAdminSession()
  try {
    const db = await getDb()
    const existing = typeof slug === 'string' ? (await db.listLooks()).find(l => l.slug === slug) : undefined
    if (!existing) return failMsg('That look no longer exists. Refresh the page.')
    const parsed = await parseLook(input, db, existing.slug)
    if (!parsed.ok) return fail(parsed.errors)
    await db.saveLook({ slug: existing.slug, position: existing.position, ...parsed.value })
    refreshStorefront()
    return { ok: true, slug: existing.slug }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the look. Please try again.')
  }
}

export async function deleteLookAction(slug: unknown): Promise<ActionResult> {
  await requireAdminSession()
  if (typeof slug !== 'string' || !slug) return failMsg('Choose a look to delete.')
  try {
    await (await getDb()).deleteLook(slug)
    refreshStorefront()
    return { ok: true }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not delete the look. Please try again.')
  }
}

/** Swap a look with its neighbour (-1 = earlier on the Lookbook page, 1 = later). */
export async function moveLookAction(slug: unknown, direction: unknown): Promise<ActionResult> {
  await requireAdminSession()
  if (typeof slug !== 'string' || (direction !== -1 && direction !== 1)) return failMsg('Choose a look to move.')
  try {
    const db = await getDb()
    const list = await db.listLooks() // already sorted by position
    const i = list.findIndex(l => l.slug === slug)
    const j = i + direction
    if (i < 0 || j < 0 || j >= list.length) return { ok: true }
    const next = [...list]
    ;[next[i], next[j]] = [next[j], next[i]]
    for (const [position, l] of next.entries()) if (l.position !== position) await db.saveLook({ ...l, position })
    refreshStorefront()
    return { ok: true }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not move the look. Please try again.')
  }
}

/* ============================== orders ============================== */
/**
 * Moves an order to a new status through the domain layer, which owns the allowed transitions, the history entry,
 * the customer emails (shipped, delivered, cancelled) and returning stock on cancel or refund.
 */
export async function updateOrderStatusAction(id: unknown, status: unknown, opts: unknown): Promise<ActionResult<{ status: OrderStatus; notified: number }>> {
  await requireAdminSession()
  const c = new Check()
  const orderId = c.str('id', id, { label: 'Order', max: 60, required: true })
  const next = c.oneOf('status', status, ORDER_STATUSES, 'status')
  const o = isRecord(opts) ? opts : {}
  const trackingNumber = c.str('trackingNumber', o.trackingNumber, { label: 'Tracking number', max: 80 })
  const carrier = c.str('carrier', o.carrier, { label: 'Carrier', max: 60 })
  const note = c.str('note', o.note, { label: 'Note', max: 300 })
  if (!c.ok || !next) return fail(c.errors)
  try {
    const shipping = next === 'shipped'
    const res = await setOrderStatus(orderId, next, clean({
      trackingNumber: shipping ? trackingNumber || undefined : undefined,
      carrier: shipping ? carrier || undefined : undefined,
      note: note || undefined,
    }))
    if (!res.ok) return failMsg(res.error)
    let notified = 0
    if (next === 'cancelled' || next === 'refunded') {
      refreshStorefront() // stock goes back on sale
      // Returned stock can end a sell-out too; notifyRestock only emails alerts that have not been notified yet.
      for (const slug of new Set(res.order.lines.map(l => l.slug))) notified += await notifyWaiting(slug)
    }
    return { ok: true, status: res.order.status, notified }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not update the order. Please try again.')
  }
}

/** Fix a typo in the carrier or tracking number of an order that has already shipped. */
export async function updateTrackingAction(id: unknown, trackingNumber: unknown, carrier: unknown): Promise<ActionResult> {
  await requireAdminSession()
  const c = new Check()
  const orderId = c.str('id', id, { label: 'Order', max: 60, required: true })
  const tn = c.str('trackingNumber', trackingNumber, { label: 'Tracking number', max: 80 })
  const cr = c.str('carrier', carrier, { label: 'Carrier', max: 60 })
  if (!c.ok) return fail(c.errors)
  try {
    const db = await getDb()
    const order = await db.getOrder(orderId)
    if (!order) return failMsg('That order no longer exists. Refresh the page.')
    if (order.status !== 'shipped' && order.status !== 'delivered') return failMsg('Tracking can only be edited once an order has shipped.')
    const now = new Date().toISOString()
    await db.saveOrder(clean({
      ...order, trackingNumber: tn || undefined, carrier: cr || undefined, updatedAt: now,
      history: [...order.history, { status: order.status, at: now, note: 'Tracking details updated' }],
    }))
    return { ok: true }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the tracking details. Please try again.')
  }
}

/* ============================== settings ============================== */
export async function saveSettingsAction(input: unknown): Promise<ActionResult> {
  await requireAdminSession()
  const c = new Check()
  const v = isRecord(input) ? input : {}
  const shippingLagos = c.whole('shippingLagos', v.shippingLagos, { label: 'Lagos shipping fee', min: 0, max: 10_000_000, required: true })
  const shippingNigeria = c.whole('shippingNigeria', v.shippingNigeria, { label: 'Nigeria shipping fee', min: 0, max: 10_000_000, required: true })
  const internationalNote = c.str('internationalNote', v.internationalNote, { label: 'International delivery note', max: 400, required: true })
  const freeShippingThreshold = c.whole('freeShippingThreshold', v.freeShippingThreshold, { label: 'Free shipping threshold', min: 0, max: 100_000_000, required: true })
  const newsletterDiscountPercent = c.whole('newsletterDiscountPercent', v.newsletterDiscountPercent, { label: 'Newsletter discount', min: 0, max: 100, required: true })
  const referralReward = c.whole('referralReward', v.referralReward, { label: 'Referral reward', min: 0, max: 10_000_000, required: true })
  const supportEmail = c.email('supportEmail', v.supportEmail, { label: 'Support email', required: true })
  let instagramUrl = c.url('instagramUrl', v.instagramUrl, { label: 'Instagram link' })
  if (instagramUrl && !isInstagramUrl(instagramUrl)) { c.fail('instagramUrl', 'Instagram link: use a link to instagram.com, for example https://www.instagram.com/yourname.'); instagramUrl = '' }
  if (instagramUrl) instagramUrl = cleanInstagramUrl(instagramUrl)
  const homeVideoUrl = c.url('homeVideoUrl', v.homeVideoUrl, { label: 'Home page video' })
  if (homeVideoUrl && !parseVideoUrl(homeVideoUrl)) c.fail('homeVideoUrl', 'Home page video: paste a YouTube, Vimeo or Instagram reel link, or a direct .mp4 / .webm file link.')
  const pickupEnabled = v.pickupEnabled === true || v.pickupEnabled === 'true'
  const ordersPaused = v.ordersPaused === true || v.ordersPaused === 'true'
  const pickupAddress = c.str('pickupAddress', v.pickupAddress, { label: 'Pickup address', max: 200 })
  // Opening hours come from day and time pickers. Leave everything empty to show no hours.
  const pickupOpens = c.str('pickupOpens', v.pickupOpens, { label: 'Opening time', max: 5 })
  const pickupCloses = c.str('pickupCloses', v.pickupCloses, { label: 'Closing time', max: 5 })
  const pickupDays = [...new Set((typeof v.pickupDays === 'string' ? v.pickupDays : '').split(',').filter(Boolean).map(Number))].filter(d => Number.isInteger(d) && d >= 0 && d <= 6)
  let pickupSchedule: PickupSchedule | null = null
  if (pickupOpens || pickupCloses || pickupDays.length) {
    if (pickupDays.length === 0) c.fail('pickupDays', 'Choose at least one day, or clear the times.')
    if (!TIME.test(pickupOpens)) c.fail('pickupOpens', 'Choose an opening time.')
    if (!TIME.test(pickupCloses)) c.fail('pickupCloses', 'Choose a closing time.')
    if (TIME.test(pickupOpens) && TIME.test(pickupCloses) && pickupCloses <= pickupOpens) c.fail('pickupCloses', 'Closing time must be after the opening time.')
    if (c.ok) pickupSchedule = { days: pickupDays.sort((a, b) => a - b), opens: pickupOpens, closes: pickupCloses }
  }
  const pickupHours = formatPickupHours(pickupSchedule)
  if (!c.ok || shippingLagos === null || shippingNigeria === null || freeShippingThreshold === null || newsletterDiscountPercent === null || referralReward === null) return fail(c.errors)
  try {
    const db = await getDb()
    const current = await db.getSettings()
    const next: StoreSettings = { ...current, shippingLagos, shippingNigeria, internationalNote, freeShippingThreshold, newsletterDiscountPercent, referralReward, supportEmail, instagramUrl, homeVideoUrl, pickupEnabled, pickupAddress, pickupHours, pickupSchedule, ordersPaused }
    await db.saveSettings(next)
    refreshStorefront() // shipping and discount copy is shown across the storefront
    return { ok: true }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the settings. Please try again.')
  }
}

/* ============================== markets ============================== */
/** Which countries are on and which extra countries exist (Admin > Markets). Nigeria is always on; built-in currencies are fixed in code. */
export async function saveMarketSettingsAction(input: unknown): Promise<ActionResult> {
  await requireAdminSession()
  const parsed = parseMarketsInput(input)
  if (Object.keys(parsed.errors).length) return fail(parsed.errors)
  try {
    const db = await getDb()
    await db.saveSettings({ ...(await db.getSettings()), markets: parsed.value })
    refreshStorefront() // the selector and prices are part of every storefront page
    return { ok: true }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the market settings. Please try again.')
  }
}

/**
 * Prices in the other markets for many products at once (the Markets price grid). Only `markets` is written, on a freshly
 * read product, so a stock change or an edit made elsewhere in the meantime is never overwritten.
 * Input: { rows: [{ slug, markets: { US: { price, previousPrice, available }, GH: ... } }] }
 */
export async function saveMarketPricesAction(input: unknown): Promise<ActionResult<{ saved: number }>> {
  await requireAdminSession()
  const rows = isRecord(input) && Array.isArray(input.rows) ? input.rows : null
  if (!rows || rows.length === 0) return failMsg('There is nothing to save.')
  if (rows.length > 300) return failMsg('That is too many products at once. Save in smaller groups.')
  const c = new Check()
  const parsed: { slug: string; markets: NonNullable<Product['markets']> }[] = []
  const settings = normalizeMarkets((await (await getDb()).getSettings()).markets)
  const editable = pricedMarkets(settings)
  for (const raw of rows) {
    const row = isRecord(raw) ? raw : {}
    const slug = c.str('rows', row.slug, { label: 'Product', max: 100, required: true })
    if (!slug) continue
    const r = parseMarketPrices(row.markets, editable, slug)
    for (const [key, message] of Object.entries(r.errors)) c.fail(key, message)
    parsed.push({ slug, markets: r.value })
  }
  if (!c.ok) return fail(c.errors)
  try {
    const db = await getDb()
    let saved = 0
    for (const { slug, markets } of parsed) {
      const fresh = await db.getProduct(slug) // re-read so a concurrent stock change is not overwritten
      if (!fresh) continue
      const next = mergeMarketPrices(fresh.markets, markets, editable)
      if (JSON.stringify(fresh.markets ?? null) === JSON.stringify(next ?? null)) continue
      await db.saveProduct(clean({ ...fresh, markets: next }))
      saved++
    }
    if (saved) refreshStorefront()
    return { ok: true, saved }
  } catch (err) {
    console.error('[admin action]', err)
    return failMsg('Could not save the prices. Please try again.')
  }
}
