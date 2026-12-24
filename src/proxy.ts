// Suggests a market from the visitor's country. It only sets a short-lived `bl_geo` cookie; it never decides
// anything: a market the shopper picked (`bl_market`) or saved on their account always wins (see
// src/components/market-context.tsx). Vercel provides the country in `x-vercel-ip-country`; elsewhere (local
// development) the header is absent and nothing is set.
import { NextResponse, type NextRequest } from 'next/server'
import { GEO_COOKIE, marketForCountry } from '@/lib/pricing/markets'

export function proxy(request: NextRequest) {
  const response = NextResponse.next()
  const market = marketForCountry(request.headers.get('x-vercel-ip-country'))
  const current = request.cookies.get(GEO_COOKIE)?.value
  if (market && current !== market) {
    response.cookies.set(GEO_COOKIE, market, { path: '/', maxAge: 60 * 60 * 24, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' })
  } else if (!market && current) {
    response.cookies.delete(GEO_COOKIE) // travelled somewhere the store does not sell to: drop the old suggestion
  }
  return response
}

export const config = {
  // Pages only: not API routes, Next internals, or files with an extension (images, fonts, robots.txt, ...).
  matcher: ['/((?!api|_next|.*\\..*).*)'],
}
