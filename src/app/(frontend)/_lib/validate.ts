// Small server-side input helpers for the storefront's server actions.
// Everything from FormData is untrusted: trim, cap length, then validate.

export const isEmail = (value: string): boolean => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)

/** A trimmed, length-capped text field ('' when missing or not a string). */
export function field(data: FormData, key: string, max = 200): string {
  const value = data.get(key)
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** Passwords are never trimmed. */
export function secret(data: FormData, key: string, max = 256): string {
  const value = data.get(key)
  return typeof value === 'string' ? value.slice(0, max) : ''
}

export const isPhone = (value: string): boolean => /^\+?[\d\s().-]{7,22}$/.test(value) && (value.match(/\d/g)?.length ?? 0) >= 7
