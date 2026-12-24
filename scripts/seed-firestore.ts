// One-off: copy the sample catalog, collections and lookbook outfits into your REAL Firestore.
// It never copies the mock's sample orders, customers, subscribers, discount codes or messages.
//
//   pnpm dlx tsx --env-file=.env.local scripts/seed-firestore.ts            (adds only what is missing; settings untouched)
//   pnpm dlx tsx --env-file=.env.local scripts/seed-firestore.ts --force    (overwrites products/collections/looks AND settings)
//
// Prices in the sample catalog are placeholders (the USD numbers in seed-data.ts times MOCK_PRICE_SCALE, 1000 by
// default). Set the real naira prices and stock counts in Admin -> Products after seeding.
import firestoreDb from '../src/lib/services/db/firestore'
import { buildSeed } from '../src/lib/services/db/seed'

const force = process.argv.includes('--force')
const project = process.env.FIREBASE_PROJECT_ID
if (!project || !process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PRIVATE_KEY) {
  console.error('Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY in .env.local first (Firebase console -> Project settings -> Service accounts).')
  process.exit(1)
}
console.log(`Seeding Firestore project "${project}"${force ? ' (overwriting)' : ' (adding only what is missing)'}`)

const seed = buildSeed()
const have = new Set((await firestoreDb.listProducts()).map(p => p.slug))
let added = 0, skipped = 0
for (const p of seed.products) {
  if (have.has(p.slug) && !force) { skipped++; continue }
  await firestoreDb.saveProduct(p)
  added++
}
console.log(`products: ${added} written, ${skipped} already there`)

const haveCampaigns = new Set((await firestoreDb.listCampaigns()).map(c => c.slug))
added = 0; skipped = 0
for (const c of seed.campaigns) {
  if (haveCampaigns.has(c.slug) && !force) { skipped++; continue }
  await firestoreDb.saveCampaign(c)
  added++
}
console.log(`collections: ${added} written, ${skipped} already there`)

const haveLooks = new Set((await firestoreDb.listLooks()).map(l => l.slug))
added = 0; skipped = 0
for (const l of seed.looks) {
  if (haveLooks.has(l.slug) && !force) { skipped++; continue }
  await firestoreDb.saveLook(l)
  added++
}
console.log(`lookbook outfits: ${added} written, ${skipped} already there (edit them in Admin -> Looks)`)

// getSettings() falls back to the defaults (and fills in any field missing from an older document, such as the
// pickup settings), so the store works with nothing stored. Settings are therefore written ONLY with --force:
// a normal run must never reset shipping, pickup or discount values the owner has already saved in the admin.
if (force) {
  await firestoreDb.saveSettings(seed.settings)
  console.log('settings: overwritten with the defaults (--force)')
} else {
  console.log('settings: left untouched (edit them in Admin -> Settings)')
}
console.log('Done. Next: set real prices and stock in Admin -> Products.')
