// Shipping zones. Pure and dependency-free: safe to import from client components and the server.
//   lagos          delivery within Lagos state            -> settings.shippingLagos
//   nigeria        every other Nigerian state (and FCT)   -> settings.shippingNigeria
//   international  not sold through checkout; quoted by email
// The free-shipping threshold (settings.freeShippingThreshold, <= 0 = none) applies to the Nigerian zones only.
import type { StoreSettings } from '@/lib/types'

export type ShippingZone = 'lagos' | 'nigeria' | 'international'

export const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo',
  'Ekiti', 'Enugu', 'Federal Capital Territory', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
  'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
]

export const INTERNATIONAL_COUNTRY_OPTION = 'Other country (we will quote you)'

const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase().replace(/\s+/g, ' ') : '')

const NIGERIA_NAMES = new Set(['nigeria', 'ng', 'nga', 'federal republic of nigeria'])

/** True when the country field means Nigeria. An empty country is treated as Nigeria (the storefront default). */
export function isNigeria(country?: string): boolean {
  const c = norm(country)
  return c === '' || NIGERIA_NAMES.has(c)
}

/** Map free text ("lagos state", "FCT", "Abuja") onto an entry of NIGERIAN_STATES, or '' when unknown. */
export function canonicalState(state?: string): string {
  const s = norm(state).replace(/ state$/, '')
  if (s === 'fct' || s === 'abuja' || s === 'fct abuja' || s === 'federal capital territory') return 'Federal Capital Territory'
  return NIGERIAN_STATES.find(n => n.toLowerCase() === s) ?? ''
}

/** Which zone an address falls in. Case/whitespace-insensitive; "Lagos" and "Lagos State" both count as Lagos. */
export function shippingZone(address: { country?: string; state?: string } | null | undefined): ShippingZone {
  if (!isNigeria(address?.country)) return 'international'
  const state = norm(address?.state).replace(/ state$/, '')
  return state === 'lagos' ? 'lagos' : 'nigeria'
}

/**
 * Shipping fee in whole naira for a zone, or null for international (no checkout price).
 * `subtotal` is the order subtotal used for the free-shipping threshold (same figure the pricing code uses).
 */
export function shippingFor(
  zone: ShippingZone,
  subtotal: number | undefined,
  settings: Pick<StoreSettings, 'shippingLagos' | 'shippingNigeria' | 'freeShippingThreshold'>,
): number | null {
  if (zone === 'international') return null
  const threshold = Number(settings.freeShippingThreshold)
  if (typeof subtotal === 'number' && Number.isFinite(threshold) && threshold > 0 && subtotal >= threshold) return 0
  const raw = zone === 'lagos' ? settings.shippingLagos : settings.shippingNigeria
  return Math.max(0, Math.round((Number(raw) || 0) * 100) / 100)
}

export const INTERNATIONAL_ERROR = 'International delivery is quoted by email. Please contact us with your address and items and we will send a shipping quote.'
