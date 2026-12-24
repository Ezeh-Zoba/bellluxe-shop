// Data access for the storefront. Reads go through the Db service (the in-memory mock
// or Firestore, chosen by DATA_MODE), so pages never import seed-data.ts directly.
// The components only depend on the Item / Campaign shapes re-exported below.
//
// Server-only: this pulls in the Db adapters (node:fs, node:crypto). Client components
// may `import type` from here but must not import the functions.
import { getDb } from './services'

export type { Photo, Item, Campaign, Variant } from './seed-data'

export const getStore = async () => {
  const db = await getDb()
  const [products, edits, allLooks] = await Promise.all([db.listProducts(), db.listCampaigns(), db.listLooks()])
  // Drafts stay private. The Lookbook also drops pieces that are gone or archived and any look left with fewer than two.
  const live = new Set(products.filter(p => p.availability !== 'archive').map(p => p.slug))
  const looks = allLooks.filter(l => l.published && l.products.filter(s => live.has(s)).length >= 2)
  return { products, edits, looks }
}

export const getProduct = async (slug: string) => (await getDb()).getProduct(slug)

export const getEdit = async (slug: string) =>
  (await (await getDb()).listCampaigns()).find(e => e.slug === slug) ?? null
