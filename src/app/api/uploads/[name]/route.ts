// Serves files stored by the MOCK Storage adapter (src/lib/services/storage/mock.ts).
// Images only, and only names of the exact shape the adapter generates, so a request can never
// reach another file (no "..", no slashes, no svg/html).
import { readUpload } from '@/lib/services/storage/mock'
import { STORED_NAME, typeForName } from '@/lib/services/storage/shared'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name: raw } = await params
  let name = raw
  try { name = decodeURIComponent(raw) } catch { /* keep raw; it fails the pattern below */ }
  const type = typeForName(name)
  if (!type || !STORED_NAME.test(name)) return new Response('Not found', { status: 404 })

  const bytes = await readUpload(name)
  if (!bytes) return new Response('Not found', { status: 404 })

  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': type,
      'Content-Length': String(bytes.byteLength),
      // The name contains a random id, so a given URL never changes: safe to cache for a year.
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
