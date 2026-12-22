// Server-side input validation for the admin actions. Everything a client sends is untrusted:
// read it as `unknown`, check it here, and only then build the object that goes to the database.
// This is a plain module (not a 'use server' file) so it can export helpers and classes.
import type { ActionResult } from './shared'

export type Fields = Record<string, string>

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Drops keys whose value is undefined (some databases refuse to store them). */
export function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}

/** http(s) links, or a site-relative path such as /shop. Rejects javascript:, data:, protocol-relative and so on. */
export function isSafeUrl(u: string): boolean {
  if (u.startsWith('/')) return !u.startsWith('//') && !u.includes('\\')
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' } catch { return false }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Collects field errors while reading values. Keep the first message per field. */
export class Check {
  errors: Fields = {}
  get ok() { return Object.keys(this.errors).length === 0 }
  fail(key: string, message: string) { if (!(key in this.errors)) this.errors[key] = message }

  str(key: string, value: unknown, o: { label: string; max: number; required?: boolean }): string {
    if (value == null) { if (o.required) this.fail(key, `${o.label} is required.`); return '' }
    if (typeof value !== 'string') { this.fail(key, `${o.label} must be text.`); return '' }
    const v = value.trim()
    if (!v) { if (o.required) this.fail(key, `${o.label} is required.`); return '' }
    if (v.length > o.max) { this.fail(key, `${o.label} must be ${o.max} characters or fewer.`); return v.slice(0, o.max) }
    return v
  }

  /** A whole number (naira amounts, counts). Accepts 12500, "12,500" or "12500". Rejects decimals. */
  whole(key: string, value: unknown, o: { label: string; min?: number; max?: number; required?: boolean }): number | null {
    const raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim().replace(/[,\s₦]/g, '') : ''
    if (raw === '') { if (o.required) this.fail(key, `${o.label} is required.`); return null }
    if (!/^-?\d+$/.test(raw)) { this.fail(key, `${o.label} must be a whole number${o.label.toLowerCase().includes('price') ? ' of naira, with no decimals' : ''}.`); return null }
    const n = Number(raw)
    if (!Number.isSafeInteger(n)) { this.fail(key, `${o.label} is too large.`); return null }
    if (o.min !== undefined && n < o.min) { this.fail(key, `${o.label} must be at least ${o.min.toLocaleString('en-US')}.`); return null }
    if (o.max !== undefined && n > o.max) { this.fail(key, `${o.label} must be at most ${o.max.toLocaleString('en-US')}.`); return null }
    return n
  }

  bool(value: unknown): boolean { return value === true }

  oneOf<T extends string>(key: string, value: unknown, allowed: readonly T[], label: string): T | undefined {
    if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T
    this.fail(key, `Choose a valid ${label}.`)
    return undefined
  }

  email(key: string, value: unknown, o: { label: string; required?: boolean }): string {
    const v = this.str(key, value, { label: o.label, max: 254, required: o.required })
    if (v && !EMAIL.test(v)) { this.fail(key, `Enter a valid email address.`); return '' }
    return v.toLowerCase()
  }

  url(key: string, value: unknown, o: { label: string; max?: number; required?: boolean }): string {
    const v = this.str(key, value, { label: o.label, max: o.max ?? 1000, required: o.required })
    if (v && !isSafeUrl(v)) { this.fail(key, `${o.label}: use a full https:// link (or a path starting with /).`); return '' }
    return v
  }
}

/** Standard failure result for a form: the first message is also shown as a summary. */
export function fail(errors: Fields, error = 'Please fix the highlighted fields.'): ActionResult<never> {
  return { ok: false, error, fieldErrors: errors }
}
export const failMsg = (error: string): ActionResult<never> => ({ ok: false, error })
