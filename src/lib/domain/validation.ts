// Strict server-side validation for everything a customer can submit at checkout.
// Inputs are treated as `unknown` (they arrive from JSON); outputs are cleaned, typed values.
// Error keys mirror the input shape so a form can map them directly:
//   email, name, address.line1|line2|city|state|country|phone, lines, lines.<i>.slug|qty|color|size, discountCode
import type { Address } from '@/lib/types'
import { MAX_LINES, MAX_QTY, isRecord, isValidEmail, normalizeEmail } from './util'

export type FieldErrors = Record<string, string>
export type QuoteLineInput = { slug: string; color?: string; size?: string; qty: number }

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g

/** String only; control characters removed, whitespace collapsed, trimmed. Non-strings become ''. */
export function cleanText(v: unknown): string {
  return typeof v === 'string' ? v.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim() : ''
}

const hasMarkup = (v: string): boolean => /[<>]/.test(v)

/** Required text field with length bounds. Writes an error and returns '' when invalid. */
function requiredText(errors: FieldErrors, key: string, raw: unknown, label: string, min: number, max: number): string {
  const v = cleanText(raw)
  if (!v) errors[key] = `${label} is required.`
  else if (v.length < min) errors[key] = `${label} is too short.`
  else if (v.length > max) errors[key] = `${label} must be ${max} characters or fewer.`
  else if (hasMarkup(v)) errors[key] = `${label} contains invalid characters.`
  else return v
  return ''
}

function optionalText(errors: FieldErrors, key: string, raw: unknown, label: string, max: number): string | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined
  if (typeof raw !== 'string') {
    errors[key] = `${label} is not valid.`
    return undefined
  }
  const v = cleanText(raw)
  if (!v) return undefined
  if (v.length > max) errors[key] = `${label} must be ${max} characters or fewer.`
  else if (hasMarkup(v)) errors[key] = `${label} contains invalid characters.`
  else return v
  return undefined
}

export function validateEmailField(errors: FieldErrors, raw: unknown, key = 'email'): string {
  const email = normalizeEmail(raw)
  if (!email) errors[key] = 'Email is required.'
  else if (!isValidEmail(email)) errors[key] = 'Enter a valid email address.'
  else return email
  return ''
}

export function validateName(errors: FieldErrors, raw: unknown, key = 'name'): string {
  const name = requiredText(errors, key, raw, 'Full name', 2, 100)
  if (name && !/\p{L}/u.test(name)) {
    errors[key] = 'Enter your full name.'
    return ''
  }
  return name
}

const PHONE = /^\+?[0-9][0-9 ().-]{5,18}[0-9]$/

export function validateAddress(errors: FieldErrors, raw: unknown): Address {
  const empty: Address = { line1: '', city: '', state: '', country: '' }
  if (!isRecord(raw)) {
    errors['address.line1'] = 'Delivery address is required.'
    return empty
  }
  const line1 = requiredText(errors, 'address.line1', raw.line1, 'Address', 3, 120)
  const line2 = optionalText(errors, 'address.line2', raw.line2, 'Address line 2', 120)
  const city = requiredText(errors, 'address.city', raw.city, 'City', 2, 80)
  const state = requiredText(errors, 'address.state', raw.state, 'State', 2, 80)
  const country = requiredText(errors, 'address.country', raw.country, 'Country', 2, 80)
  let phone = optionalText(errors, 'address.phone', raw.phone, 'Phone number', 24)
  if (phone && !PHONE.test(phone)) {
    errors['address.phone'] = 'Enter a valid phone number.'
    phone = undefined
  }
  const address: Address = { line1, city, state, country }
  if (line2) address.line2 = line2
  if (phone) address.phone = phone
  return address
}

/** Store pickup needs no address: only an optional phone number so the store can reach the customer. */
export function validatePickupPhone(errors: FieldErrors, raw: unknown): string | undefined {
  const phone = optionalText(errors, 'address.phone', isRecord(raw) ? raw.phone : undefined, 'Phone number', 24)
  if (phone && !PHONE.test(phone)) {
    errors['address.phone'] = 'Enter a valid phone number.'
    return undefined
  }
  return phone
}

/**
 * Validate raw cart lines. Returns cleaned lines (same order). Errors are keyed `lines` or `lines.<i>.<field>`.
 * Duplicates are allowed here; pricing merges them.
 */
export function parseLineInputs(raw: unknown, errors: FieldErrors): QuoteLineInput[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    errors.lines = 'Your bag is empty.'
    return []
  }
  if (raw.length > MAX_LINES) {
    errors.lines = `You can order at most ${MAX_LINES} different items at once.`
    return []
  }
  const out: QuoteLineInput[] = []
  raw.forEach((item, i) => {
    const at = (f: string) => `lines.${i}.${f}`
    if (!isRecord(item)) {
      errors[`lines.${i}`] = 'This item is not valid.'
      return
    }
    const slug = cleanText(item.slug)
    if (!slug || slug.length > 120 || hasMarkup(slug)) {
      errors[at('slug')] = 'This item is not valid.'
      return
    }
    const qty = item.qty
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      errors[at('qty')] = `Quantity must be a whole number between 1 and ${MAX_QTY}.`
      return
    }
    const color = optionalText(errors, at('color'), item.color, 'Colour', 60)
    const size = optionalText(errors, at('size'), item.size, 'Size', 20)
    const line: QuoteLineInput = { slug, qty }
    if (color) line.color = color
    if (size) line.size = size
    out.push(line)
  })
  return out
}

/** Optional discount code: blank -> undefined; otherwise trimmed and length-capped. */
/** The bag's optional "Order note": plain text, at most 300 characters. */
export function parseOrderNote(errors: FieldErrors, raw: unknown): string | undefined {
  return optionalText(errors, 'note', raw, 'Order note', 300)
}

export function parseDiscountCode(errors: FieldErrors, raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'string') {
    errors.discountCode = 'That discount code is not valid.'
    return undefined
  }
  const code = cleanText(raw)
  if (!code) return undefined
  if (code.length > 40 || /\s/.test(code) || hasMarkup(code)) {
    errors.discountCode = 'That discount code is not valid.'
    return undefined
  }
  return code
}

export const firstError = (errors: FieldErrors): { key: string; message: string } | null => {
  const entry = Object.entries(errors)[0]
  return entry ? { key: entry[0], message: entry[1] } : null
}
