// Back-in-stock alerts: a shopper leaves their email on a sold-out product and is emailed once when it has
// stock again. Alerts are per product (stock is tracked per product, not per colour/size); colour and size are
// kept so the email can say which variant they asked for.
//
// subscribeStockAlert dedupes on email+slug+color+size while un-notified and caps each address at
// MAX_ALERTS_PER_EMAIL open alerts. notifyRestock(slug) emails + marks every open alert for a product once it
// has stock; call it after ANY stock increase (setOrderStatus does so on cancel/refund; admin stock edits
// must call it too).
import { getDb } from '@/lib/services'
import { trySendEmail } from '@/lib/emails/send'
import type { StockAlert } from '@/lib/types'
import { withLock } from './lock'
import { cleanText, validateEmailField, type FieldErrors } from './validation'
import { clone, errorMessage, newId, normalizeEmail, nowIso, stripUndefined } from './util'

export const MAX_ALERTS_PER_EMAIL = 5

export type StockAlertInput = { email: string; slug: string; color?: string; size?: string }
export type StockAlertResult = { ok: true } | { ok: false; error: string }

const same = (a?: string, b?: string): boolean => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()
const GENERIC_FAIL = 'We could not save your alert right now. Please try again.'

function optional(raw: unknown, max: number): { ok: true; value?: string } | { ok: false } {
  if (raw === undefined || raw === null || raw === '') return { ok: true }
  if (typeof raw !== 'string') return { ok: false }
  const v = cleanText(raw)
  if (!v) return { ok: true }
  if (v.length > max || /[<>]/.test(v)) return { ok: false }
  return { ok: true, value: v }
}

export async function subscribeStockAlert(input: StockAlertInput): Promise<StockAlertResult> {
  const errors: FieldErrors = {}
  const email = validateEmailField(errors, input?.email)
  if (!email) return { ok: false, error: errors.email ?? 'Enter a valid email address.' }
  const slug = cleanText(input?.slug)
  if (!slug || slug.length > 120 || /[<>]/.test(slug)) return { ok: false, error: 'That product could not be found.' }
  const color = optional(input?.color, 60)
  const size = optional(input?.size, 20)
  if (!color.ok || !size.ok) return { ok: false, error: 'That colour or size is not valid.' }

  try {
    const db = await getDb()
    const product = await db.getProduct(slug)
    if (!product || product.availability !== 'available') return { ok: false, error: 'That product could not be found.' }
    if (typeof product.stock !== 'number' || product.stock > 0) {
      return { ok: false, error: 'This item is in stock right now, so you can add it to your bag.' }
    }

    // The chosen colour/size must exist on the product (canonicalised so duplicates dedupe).
    const variants = product.variants ?? []
    let canonColor: string | undefined
    let canonSize: string | undefined
    if (color.value) {
      const v = variants.find(x => same(x.color, color.value))
      if (!v) return { ok: false, error: 'That colour is not available for this product.' }
      canonColor = v.color
    }
    if (size.value) {
      const pool = canonColor ? variants.filter(x => same(x.color, canonColor)) : variants
      const found = pool.flatMap(v => v.sizes ?? []).find(s => same(s, size.value))
      if (!found) return { ok: false, error: 'That size is not available for this product.' }
      canonSize = found
    }

    return await withLock(`stock-alert:${email}`, async (): Promise<StockAlertResult> => {
      const open = (await db.listStockAlerts()).filter(a => !a.notified && normalizeEmail(a.email) === email)
      if (open.some(a => a.slug === product.slug && same(a.color, canonColor) && same(a.size, canonSize))) return { ok: true } // already waiting
      if (open.length >= MAX_ALERTS_PER_EMAIL) {
        return { ok: false, error: `You can follow up to ${MAX_ALERTS_PER_EMAIL} sold-out items at a time. We will email you as soon as one is back.` }
      }
      await db.saveStockAlert(stripUndefined({ id: newId('alert'), email, slug: product.slug, color: canonColor, size: canonSize, createdAt: nowIso(), notified: false }))
      return { ok: true }
    })
  } catch (e) {
    console.error(`[stock-alerts] subscribe failed: ${errorMessage(e)}`)
    return { ok: false, error: GENERIC_FAIL }
  }
}

/**
 * Email (and mark notified) every open alert for `slug` if the product can be bought now. Returns how many
 * emails went out. An alert whose email failed stays open so the next restock retries it. Never throws.
 */
export async function notifyRestock(slug: string): Promise<number> {
  const key = typeof slug === 'string' ? slug.trim() : ''
  if (!key) return 0
  try {
    return await withLock(`restock:${key}`, async () => {
      const db = await getDb()
      const product = await db.getProduct(key)
      if (!product || product.availability !== 'available') return 0
      if (typeof product.stock === 'number' && product.stock <= 0) return 0

      const waiting = (await db.listStockAlerts()).filter(a => a.slug === key && !a.notified)
      let sent = 0
      for (const alert of waiting) {
        const claimed: StockAlert = { ...clone(alert), notified: true } // claim first: a duplicate run must not re-send
        await db.saveStockAlert(claimed)
        const ok = await trySendEmail('back-in-stock', alert.email, {
          name: product.name,
          slug: product.slug,
          color: alert.color,
          size: alert.size,
          image: product.photos?.[0]?.url,
        })
        if (ok) sent++
        else await db.saveStockAlert(alert) // release the claim so a later restock retries
      }
      return sent
    })
  } catch (e) {
    console.error(`[stock-alerts] notifyRestock(${key}) failed: ${errorMessage(e)}`)
    return 0
  }
}
