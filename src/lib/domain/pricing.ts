// Server-side pricing. The ONLY place a payable amount is computed: client prices are never read.
// quote() looks every product up in the Db, checks availability and stock, applies shipping and an
// optional validated discount, and returns the exact lines/totals an order will be created with.
import { getDb } from '@/lib/services'
import { INTERNATIONAL_ERROR, shippingFor, shippingZone } from '@/lib/shipping'
import type { Fulfilment, OrderLine, Product } from '@/lib/types'
import { creditCap } from './credit'
import { discountAmount, validateDiscount } from './discounts'
import { MAX_QTY, round2, stripUndefined } from './util'
import { firstError, parseLineInputs, type FieldErrors, type QuoteLineInput } from './validation'

export type { QuoteLineInput }
export type QuoteInput = {
  lines: QuoteLineInput[]
  discountCode?: string
  email?: string
  userId?: string | null
  /** Spend the signed-in user's referral credit. Ignored for guests; the amount is read from the Db, never the client. */
  useCredit?: boolean
  /** Delivery destination, used to pick the shipping zone. Without it the rest-of-Nigeria rate applies. */
  address?: { country?: string; state?: string }
  /** 'pickup' = collect from the store: no delivery fee, no address. Anything else is a delivery. */
  fulfilment?: Fulfilment
}
export type QuoteResult =
  | { ok: true; lines: OrderLine[]; subtotal: number; shipping: number; discount: number; discountCode?: string; creditUsed: number; total: number }
  // `field` is an additive hint naming the offending input (e.g. "lines.0.qty" or "discountCode").
  | { ok: false; error: string; field?: string }

const fail = (error: string, field?: string): QuoteResult => (field ? { ok: false, error, field } : { ok: false, error })
const same = (a?: string, b?: string): boolean => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

type Variant = NonNullable<Product['variants']>[number]

/** Pick the variant a line refers to. 'ambiguous' = several colourways and none chosen. */
function resolveVariant(product: Product, color?: string): Variant | undefined | 'ambiguous' | 'unknown' {
  const variants = product.variants ?? []
  if (variants.length === 0) return undefined
  if (color) {
    const match = variants.find(v => same(v.color, color))
    if (match) return match
    if (same(color, 'original')) return variants.find(v => !v.color) ?? (variants.some(v => v.color) ? 'unknown' : variants[0])
    return variants.some(v => v.color) ? 'unknown' : variants[0] // no colourways exist: ignore the stray colour
  }
  return variants.length === 1 ? variants[0] : 'ambiguous'
}

export async function quote(input: QuoteInput): Promise<QuoteResult> {
  const errors: FieldErrors = {}
  const parsed = parseLineInputs(input?.lines, errors)
  const bad = firstError(errors)
  if (bad) return fail(bad.message, bad.key)

  const db = await getDb()
  const slugs = [...new Set(parsed.map(l => l.slug))]
  const found = await Promise.all(slugs.map(async slug => [slug, await db.getProduct(slug)] as const))
  const products = new Map(found)

  // Resolve every raw line to a priced OrderLine, merging identical product/colour/size lines.
  const merged = new Map<string, { line: OrderLine; index: number }>()
  for (const [index, raw] of parsed.entries()) {
    const at = (f: string) => `lines.${index}.${f}`
    const product = products.get(raw.slug)
    if (!product) return fail('One of the items in your bag could not be found.', at('slug'))
    if (product.availability !== 'available') return fail(`${product.name} is no longer available.`, at('slug'))
    const unitPrice = round2(Number(product.price))
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) return fail(`${product.name} cannot be purchased right now.`, at('slug'))

    const variant = resolveVariant(product, raw.color)
    if (variant === 'ambiguous') return fail(`Choose a colour for ${product.name}.`, at('color'))
    if (variant === 'unknown') return fail(`That colour is not available for ${product.name}.`, at('color'))

    const sizes = variant?.sizes ?? []
    let size: string | undefined
    if (sizes.length > 0) {
      if (!raw.size) return fail(`Choose a size for ${product.name}.`, at('size'))
      size = sizes.find(s => same(s, raw.size))
      if (!size) return fail(`Size ${raw.size} is not available for ${product.name}.`, at('size'))
    }
    const color = variant?.color

    const key = `${raw.slug}|${color ?? ''}|${size ?? ''}`
    const existing = merged.get(key)
    if (existing) {
      existing.line.qty += raw.qty
      if (existing.line.qty > MAX_QTY) return fail(`You can order at most ${MAX_QTY} of each item.`, at('qty'))
    } else {
      merged.set(key, {
        index,
        line: stripUndefined({
          slug: product.slug,
          name: product.name,
          color,
          size,
          qty: raw.qty,
          unitPrice,
          image: variant?.photos?.[0]?.url ?? product.photos?.[0]?.url,
        }),
      })
    }
  }

  // Stock is per product (not per variant): add up every line of the same product.
  const wanted = new Map<string, { qty: number; index: number }>()
  for (const { line, index } of merged.values()) {
    const w = wanted.get(line.slug)
    if (w) w.qty += line.qty
    else wanted.set(line.slug, { qty: line.qty, index })
  }
  for (const [slug, { qty, index }] of wanted) {
    const product = products.get(slug)!
    if (typeof product.stock !== 'number') continue // untracked: unlimited
    if (product.stock <= 0) return fail(`${product.name} is sold out.`, `lines.${index}.qty`)
    if (qty > product.stock) return fail(`Only ${product.stock} of ${product.name} left in stock.`, `lines.${index}.qty`)
  }

  const lines = [...merged.values()].map(m => m.line)
  const subtotal = round2(lines.reduce((sum, l) => sum + round2(l.unitPrice * l.qty), 0))

  const settings = await db.getSettings()
  // Zone by delivery address (no address yet = the rest-of-Nigeria rate). International is never priced here:
  // those orders are quoted by email. A threshold of 0 (or unset) means "no free-shipping offer".
  let shipping = 0
  if (input.fulfilment === 'pickup') {
    // Store pickup is free and needs no address. It can be switched off in Admin > Settings.
    if (!settings.pickupEnabled) return fail('Store pickup is not available right now. Please choose delivery.', 'fulfilment')
  } else {
    const zone = shippingZone(input.address)
    const zoned = shippingFor(zone, subtotal, settings)
    if (zoned === null) return fail(INTERNATIONAL_ERROR, 'address.country')
    shipping = round2(zoned)
  }

  let discount = 0
  let discountCode: string | undefined
  const entered = typeof input.discountCode === 'string' ? input.discountCode.trim() : ''
  if (entered) {
    const check = await validateDiscount(entered, { email: input.email, userId: input.userId })
    if (!check.ok) return fail(check.error, 'discountCode')
    discount = discountAmount(check.discount, subtotal)
    discountCode = check.discount.code
  }

  const payable = round2(subtotal - discount + shipping)
  // Referral credit: only for a real signed-in account, capped by its stored balance (never a client number),
  // and always leaving MIN_PAYABLE to pay online.
  let creditUsed = 0
  if (input.useCredit === true && typeof input.userId === 'string' && input.userId) {
    const user = await db.getUser(input.userId)
    if (user) creditUsed = creditCap(user.rewardCredit, payable)
  }
  const total = round2(payable - creditUsed)
  return discountCode
    ? { ok: true, lines, subtotal, shipping, discount, discountCode, creditUsed, total }
    : { ok: true, lines, subtotal, shipping, discount, creditUsed, total }
}
