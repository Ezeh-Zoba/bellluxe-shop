import type { NextConfig } from 'next'
import { withBotId } from 'botid/next/config'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'bellsluxury.com', pathname: '/wp-content/uploads/**' }],
  },
  env: {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  },
  // Old WordPress / WooCommerce URLs (bellsluxury.com before the move to Vercel), so bookmarks, search results and
  // shared links keep working. Permanent (308) so search engines transfer the old pages' standing to the new ones.
  // Order matters: the specific product slugs come before the generic /product/:slug rule.
  async redirects() {
    const permanent = true
    return [
      // Colours that were separate WooCommerce products are now colourways of one piece.
      { source: '/product/blx-stripe-rugby-polo-2', destination: '/shop/blx-stripe-rugby-polo', permanent },
      { source: '/product/evolution-ii-black', destination: '/shop/evolution-ii', permanent },
      { source: '/product/nsow-black', destination: '/shop/nsow', permanent },
      { source: '/product/:slug', destination: '/shop/:slug', permanent },
      { source: '/shop-2', destination: '/shop', permanent },
      { source: '/shop-3', destination: '/shop', permanent },
      { source: '/product-category/:path*', destination: '/shop', permanent },
      { source: '/product-tag/:path*', destination: '/shop', permanent },
      { source: '/my-account', destination: '/account', permanent },
      { source: '/my-account/:path*', destination: '/account', permanent },
      { source: '/privacy-policy', destination: '/privacy', permanent },
      { source: '/terms-and-conditions', destination: '/terms', permanent },
      { source: '/refund_returns', destination: '/shipping-returns', permanent },
      { source: '/refund-returns', destination: '/shipping-returns', permanent },
      { source: '/contact-us', destination: '/contact', permanent },
      { source: '/about-us', destination: '/about', permanent },
      { source: '/faqs', destination: '/faq', permanent },
    ]
  },
}

export default withBotId(nextConfig)
