// Data access for the storefront. Currently reads the local seed catalog.
// Swap these three functions for Firestore reads when the backend is connected;
// the components only depend on the Item / Campaign shapes.
import { products, edits } from './seed-data'

export type { Photo, Item, Campaign, Variant } from './seed-data'

export const getStore = async () => ({ products, edits })
export const getProduct = async (slug: string) => products.find(p => p.slug === slug) ?? null
export const getEdit = async (slug: string) => edits.find(e => e.slug === slug) ?? null
