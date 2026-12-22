// Single place for the facts the legal pages share. Fill the placeholders before launch.

export const LAST_UPDATED = '22 December 2026'

/** Shown in the "Business details" block on every legal page. Replace the [bracketed] values. */
export const BUSINESS: [label: string, value: string][] = [
  ['Trading name', 'Belluxe Studios'],
  ['Registered business name', '[Registered business name]'],
  ['RC number', '[RC number]'],
  ['Business address', '[Business address], Lagos, Nigeria'],
  ['Data protection contact', '[Name of data protection contact]'],
]

/** "NGN 4,000" style amount for legal copy. */
export const ngn = (amount: number) => `NGN ${Math.round(amount).toLocaleString('en-NG')}`
