import type { NextConfig } from 'next'
import { withBotId } from 'botid/next/config'

// ---- Security headers -------------------------------------------------------------------------------------------
// Sent on every route. See docs/security.md ("Security headers") before changing the policy.
const isProd = process.env.NODE_ENV === 'production'

// The Firebase auth domain (the sign-in popup and iframe load from it). Only a plain hostname is accepted, so a stray
// character in the env var can never inject a second header value.
const rawAuthDomain = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '').trim()
const authDomain = /^[a-z0-9.-]+$/i.test(rawAuthDomain) ? `https://${rawAuthDomain}` : ''

const contentSecurityPolicy = [
  "default-src 'self'",
  // Next injects inline bootstrap scripts and the app has an inline theme script, so 'unsafe-inline' is needed (a
  // nonce would force every page to render dynamically). 'unsafe-eval' is dev only (React debugging in next dev).
  // apis.google.com / www.gstatic.com: Firebase Auth loads Google's gapi script for the sign-in popup.
  // js.paystack.co / *.paystack.com: in case Paystack's inline popup is used (today the browser is redirected).
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"} https://apis.google.com https://www.gstatic.com https://js.paystack.co https://*.paystack.com`,
  // fonts.googleapis.com serves the CSS that styles.css @imports; Next and Tailwind also emit inline styles.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  // Any https image: admin-set image URLs, Firebase Storage, bellsluxury.com, i.ytimg.com video thumbnails.
  "img-src 'self' data: blob: https:",
  // Local home film (/video), admin uploads, direct https video files.
  "media-src 'self' blob: https:",
  // Cormorant Garamond and Metal Mania files.
  "font-src 'self' data: https://fonts.gstatic.com",
  // Firebase Auth REST calls (identitytoolkit, securetoken, *.googleapis.com), Google sign-in, Paystack, and the
  // Firebase auth domain. BotID and the app's own API are covered by 'self'.
  ['connect-src', "'self'", 'https://*.googleapis.com', 'https://apis.google.com', 'https://accounts.google.com', 'https://*.firebaseapp.com', 'https://*.firebaseio.com', 'wss://*.firebaseio.com', 'https://*.paystack.com', 'https://*.paystack.co', authDomain].filter(Boolean).join(' '),
  // Embeds: YouTube (privacy domain), Vimeo and Instagram (home film / lookbook links set in the admin), the Google
  // sign-in popup's hidden iframes (accounts.google.com, the auth domain, gapi on *.googleapis.com) and Paystack.
  ['frame-src', "'self'", 'https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://player.vimeo.com', 'https://www.instagram.com', 'https://accounts.google.com', 'https://*.firebaseapp.com', 'https://*.googleapis.com', 'https://checkout.paystack.com', 'https://*.paystack.com', 'https://*.paystack.co', authDomain].filter(Boolean).join(' '),
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'", // no one may embed the site (same as X-Frame-Options: DENY). form-action is left unset on purpose.
  ...(isProd ? ['upgrade-insecure-requests'] : []),
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self)' },
  // same-origin-allow-popups (not same-origin): the Google sign-in popup (signInWithPopup) must keep its opener link.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  // Strict-Transport-Security is already sent by Vercel.
]

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'bellsluxury.com', pathname: '/wp-content/uploads/**' }],
  },
  env: {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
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
