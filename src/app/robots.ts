import type { MetadataRoute } from 'next'
import { absoluteUrl, indexingAllowed } from '@/lib/seo'

// Driven by the same flag as the root metadata (indexingAllowed in src/lib/seo.ts, set in src/lib/site-config.ts).
// While robots.index is false the whole site is disallowed and no sitemap is advertised. At launch (index: true)
// crawlers may read the storefront; private, transactional and tool routes stay out, and the sitemap is listed.
export default function robots(): MetadataRoute.Robots {
  if (!indexingAllowed) return { rules: { userAgent: '*', disallow: '/' } }
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/api/uploads/'],
      disallow: ['/admin', '/api/', '/account', '/cart', '/checkout', '/order-confirmation', '/track-order', '/login', '/signup', '/forgot-password', '/wishlist', '/dev'],
    },
    sitemap: absoluteUrl('/sitemap.xml'),
  }
}
