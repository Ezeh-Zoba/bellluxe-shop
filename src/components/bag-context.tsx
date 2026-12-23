'use client'

// Lets server-rendered pages (checkout, order confirmation, ...) that are passed to <Storefront>
// as children read and clear the client-side bag without owning its state.
// The bag itself stays in Storefront + localStorage ('belluxe-bag').
import { createContext, useContext } from 'react'
import type { Product, StoreSettings } from '@/lib/types'

export type BagLine = { slug: string; variant: number; size: string; qty: number; p: Product }

export type BagApi = {
  /** false until localStorage has been read (do not render "empty bag" before this). */
  ready: boolean
  lines: BagLine[]
  count: number
  subtotal: number
  /** "This order is a gift" and the optional order note, set in the bag and sent with the order at checkout. */
  gift: boolean
  note: string
  /** Empties the bag and resets the gift flag and note. */
  clear: () => void
  settings?: StoreSettings
}

const BagContext = createContext<BagApi | null>(null)
export const BagProvider = BagContext.Provider

export function useBag(): BagApi {
  const value = useContext(BagContext)
  if (!value) throw new Error('useBag must be used inside the storefront shell')
  return value
}
