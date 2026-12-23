// Browsers ask for /favicon.ico no matter what <link rel="icon"> says. There is no .ico file, so the
// request used to fall into the storefront catch-all and render a full 404 page (layout, database
// reads, banner) for a one-byte question, which could 500. Answer it here instead: a cheap redirect to
// the real icon (public/brand/favicon.ico, the Belluxe wheel, also in the layout metadata). No layout, no services.
export const dynamic = 'force-static'

export function GET() {
  return new Response(null, {
    status: 307,
    headers: {
      Location: '/brand/favicon.ico?v=2',
      'Cache-Control': 'public, max-age=86400',
    },
  })
}
