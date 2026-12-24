export const sections = [
  { slug: '', name: 'Overview' }, { slug: 'products', name: 'Products' }, { slug: 'orders', name: 'Orders' },
  { slug: 'inventory', name: 'Inventory' }, { slug: 'customers', name: 'Customers' }, { slug: 'messages', name: 'Messages' },
  { slug: 'collections', name: 'Collections' }, { slug: 'looks', name: 'Looks' }, { slug: 'markets', name: 'Markets' }, { slug: 'newsletter', name: 'Newsletter' }, { slug: 'settings', name: 'Settings' },
]

/** True for `/admin` and for exactly one known section below it. Used before anything streams, so unknown URLs get a real 404. */
export const isKnownSection = (segments: string[] | undefined): boolean => {
  const [slug = '', extra] = segments ?? []
  return !extra && sections.some(s => s.slug === slug)
}
