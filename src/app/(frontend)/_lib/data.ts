// Data every storefront page needs: the catalog (stock-aware, read through store-data.ts) + store settings.
import { getDb } from '@/lib/services'
import { getStore } from '@/lib/store-data'
import type { StoreSettings } from '@/lib/types'

export async function getSettings(): Promise<StoreSettings> {
  return (await getDb()).getSettings()
}

export async function getStorefrontData() {
  const [store, settings] = await Promise.all([getStore(), getSettings()])
  return { ...store, settings }
}

export const noIndex = { index: false, follow: false } as const
