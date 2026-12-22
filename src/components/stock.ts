// Stock helpers shared by cards, product pages, the bag and checkout.
// `stock` is per product. null/undefined means "not tracked" (always purchasable).
import type { Product } from '@/lib/types'

/** Show an "Only N left" cue at or below this many units. */
export const LOW_STOCK_AT = 5
/** Existing per-line purchase cap (kept from the original storefront). */
export const MAX_PER_LINE = 10

type Stocked = Pick<Product, 'availability' | 'stock'>

const tracked = (p: Stocked): number | null => (typeof p.stock === 'number' ? p.stock : null)

/** Archive pieces and anything tracked at 0 (or below) cannot be bought. */
export const isSoldOut = (p: Stocked): boolean => p.availability !== 'available' || (tracked(p) ?? 1) <= 0

export const isLowStock = (p: Stocked): boolean => {
  const s = tracked(p)
  return p.availability === 'available' && s !== null && s > 0 && s <= LOW_STOCK_AT
}

export const lowStockLabel = (p: Stocked): string | null => (isLowStock(p) ? `Only ${tracked(p)} left` : null)

/** Largest quantity a customer may put in one bag line. */
export const maxQty = (p: Stocked): number => {
  const s = tracked(p)
  return Math.max(0, Math.min(s === null ? MAX_PER_LINE : s, MAX_PER_LINE))
}
