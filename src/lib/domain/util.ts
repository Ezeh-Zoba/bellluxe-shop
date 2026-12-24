// Small shared helpers for the domain layer. Leaf module: imports nothing from the domain.
// Server-only: uses node:crypto. Never import from a client component.
import { randomInt, randomUUID } from 'node:crypto'
import type { Order, OrderStatus } from '@/lib/types'

/** Max units of one item (same product, colour and size) in a single order. */
export const MAX_QTY = 10
/** Max distinct lines in a single order. */
export const MAX_LINES = 20
/** A product at or below this many units triggers the low-stock admin alert. */
export const LOW_STOCK_THRESHOLD = 3
/** Statuses that count as a completed sale (revenue, order counts, "has paid before"). */
export const PAID_STATUSES: readonly OrderStatus[] = ['paid', 'processing', 'ready', 'shipped', 'delivered']
export const ALL_STATUSES: readonly OrderStatus[] = ['pending', 'paid', 'processing', 'ready', 'shipped', 'delivered', 'cancelled', 'refunded']

export const nowIso = (): string => new Date().toISOString()

/** Money is whole naira in practice, but round to kobo so float noise can never leak into totals. */
export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100

/** Db results are treated as immutable snapshots: clone before mutating (the mock Db may hand out live references). */
export function clone<T>(value: T): T {
  return structuredClone(value)
}

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Public site origin without a trailing slash ('' when unset). */
export const siteUrl = (): string => (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '')

/** Remove `undefined` values deeply (Firestore rejects them) without touching class instances. */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripUndefined) as unknown as T
  if (isRecord(value) && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) if (v !== undefined) out[k] = stripUndefined(v)
    return out as T
  }
  return value
}

// ---------------------------------------------------------------- email addresses

export const normalizeEmail = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase() : '')

const LOCAL_PART = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i
const TLD = /^(?:[a-z]{2,24}|xn--[a-z0-9-]{2,20})$/i

/** Practical RFC-5322 subset: one @, sane local part, dotted domain, alphabetic TLD, no whitespace/CRLF. */
export function isValidEmail(value: string): boolean {
  if (typeof value !== 'string' || value.length < 6 || value.length > 254) return false
  const at = value.indexOf('@')
  if (at < 1 || at !== value.lastIndexOf('@')) return false
  const local = value.slice(0, at)
  const domain = value.slice(at + 1)
  if (local.length > 64 || !LOCAL_PART.test(local)) return false
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false
  const labels = domain.split('.')
  if (labels.length < 2 || !labels.every(l => DOMAIN_LABEL.test(l))) return false
  return TLD.test(labels[labels.length - 1])
}

// ---------------------------------------------------------------- order helpers

/** True when the order was ever paid (covers cancelled/refunded orders that had been paid first). */
export const wasEverPaid = (o: Pick<Order, 'status' | 'history'>): boolean =>
  PAID_STATUSES.includes(o.status) || o.status === 'refunded' || (o.history ?? []).some(h => h.status === 'paid')

/** ISO timestamp of the first payment, falling back to creation time. */
export const paidAt = (o: Pick<Order, 'history' | 'createdAt'>): string =>
  (o.history ?? []).find(h => h.status === 'paid')?.at ?? o.createdAt

// ---------------------------------------------------------------- randomness

/** Unambiguous uppercase alphabet (no 0/O/1/I) for codes people type by hand. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function randomCode(length: number, alphabet: string = CODE_ALPHABET): string {
  let out = ''
  for (let i = 0; i < length; i++) out += alphabet[randomInt(alphabet.length)]
  return out
}

export const newId = (prefix: string): string => `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 16)}`
