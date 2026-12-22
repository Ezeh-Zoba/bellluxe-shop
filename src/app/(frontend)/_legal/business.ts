// Single place for the facts the legal pages share. Fill the placeholders before launch.

import { mockedServices } from '@/lib/services'
import { devToolsAllowed } from '../dev/guard'

export const LAST_UPDATED = '22 December 2026'

/**
 * True only while the app runs with mocked services (the same condition that shows the "Mock mode" badge).
 * Placeholder details and "fill this in" notes are shown only then; live builds never show them.
 */
export const sampleMode = (): boolean => mockedServices().length > 0 && devToolsAllowed()

/** A value still waiting for the store owner to fill it in ("[Registered business name]"). */
export const isPlaceholder = (value: string): boolean => /\[[^\]]+\]/.test(value)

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
