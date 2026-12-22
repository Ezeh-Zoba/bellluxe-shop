// Small request/response helpers for the route handlers in src/app/api. Server-only.
import { siteUrl } from './util'

export type ParsedBody = { ok: true; data: unknown } | { ok: false; status: number; error: string }

/** Read and parse a JSON body with a size cap. Never throws. */
export async function readJson(request: Request, maxBytes = 64 * 1024): Promise<ParsedBody> {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413, error: 'Request body is too large.' }
  let text: string
  try {
    text = await request.text()
  } catch {
    return { ok: false, status: 400, error: 'Could not read the request body.' }
  }
  if (text.length > maxBytes) return { ok: false, status: 413, error: 'Request body is too large.' }
  if (!text.trim()) return { ok: false, status: 400, error: 'Request body is empty.' }
  try {
    return { ok: true, data: JSON.parse(text) }
  } catch {
    return { ok: false, status: 400, error: 'Request body must be valid JSON.' }
  }
}

const first = (v: string | null): string => v?.split(',')[0]?.trim() ?? ''

/**
 * Public origin the browser used to reach us (works behind the Figma/Vercel proxies and on localhost).
 * Falls back to the request URL, then NEXT_PUBLIC_SITE_URL.
 */
export function requestOrigin(request: Request): string {
  const h = request.headers
  const host = first(h.get('x-forwarded-host')) || first(h.get('host'))
  if (host && /^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(host)) {
    const hostname = host.replace(/:\d+$/, '').toLowerCase()
    const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0' || hostname.endsWith('.localhost')
    const proto = first(h.get('x-forwarded-proto')) || (local ? 'http' : 'https')
    if (proto === 'http' || proto === 'https') return `${proto}://${host}`
  }
  try {
    return new URL(request.url).origin
  } catch {
    return siteUrl() || 'http://localhost:3000'
  }
}

/**
 * Cheap CSRF guard for JSON endpoints: browsers label cross-site requests with Sec-Fetch-Site.
 * Non-browser clients (curl, server-to-server) send no such header and pass.
 */
export const isCrossSite = (request: Request): boolean => request.headers.get('sec-fetch-site') === 'cross-site'

const NO_STORE = { 'Cache-Control': 'no-store' }

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } })
}

export function tooManyRequests(retryAfterSec: number): Response {
  return json({ ok: false, error: 'Too many attempts. Please wait a few minutes and try again.' }, 429, { 'Retry-After': String(retryAfterSec) })
}
