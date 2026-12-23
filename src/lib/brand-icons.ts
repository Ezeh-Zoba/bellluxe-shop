import type { Metadata } from 'next'

// Browser tab, bookmark and home-screen icons: the Belluxe wheel on a light tile (public/brand/icon-*.png,
// apple-touch-icon.png, favicon.ico), made from the temporary logo image. Replace those files when the SVG arrives.
// The "?v=2" only forces browsers to drop the previous icon they cached; bump it when the files change again.
const v = '?v=2'
export const BRAND_ICONS: NonNullable<Metadata['icons']> = {
  icon: [
    { url: `/brand/icon-32.png${v}`, sizes: '32x32', type: 'image/png' },
    { url: `/brand/icon-192.png${v}`, sizes: '192x192', type: 'image/png' },
  ],
  shortcut: `/brand/favicon.ico${v}`,
  apple: [{ url: `/brand/apple-touch-icon.png${v}`, sizes: '180x180', type: 'image/png' }],
}
