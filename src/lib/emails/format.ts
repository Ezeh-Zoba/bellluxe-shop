// Formatting helpers shared by the email templates and the domain layer. No domain imports.

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Escape a value for safe interpolation into HTML text or a quoted attribute value. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, ch => ENTITIES[ch])
}

const NAIRA = '\u20A6'

/** Naira amount as plain text: "₦12,500", or "₦12,500.50" when kobo are present. */
export function formatNaira(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0
  const abs = Math.abs(n)
  const whole = Math.abs(abs - Math.round(abs)) < 0.005
  const [int, frac] = (whole ? String(Math.round(abs)) : abs.toFixed(2)).split('.')
  return `${n < 0 ? '-' : ''}${NAIRA}${int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${frac ? `.${frac}` : ''}`
}

/** Same as formatNaira but with an HTML entity for the naira sign (survives legacy charset handling). */
export const formatNairaHtml = (amount: number): string => formatNaira(amount).replace(NAIRA, '&#8358;')

/** IANA zone used for human-facing dates and the dashboard day buckets. */
export const storeTimeZone = (): string => process.env.STORE_TIMEZONE || 'Africa/Lagos'

export function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  try {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: storeTimeZone() }).format(d)
  } catch {
    return d.toISOString().slice(0, 10)
  }
}
