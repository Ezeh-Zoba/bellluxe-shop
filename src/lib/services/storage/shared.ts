// Rules shared by the mock Storage adapter and the /api/uploads route: which files are accepted,
// how names are made safe, and how a stored name maps back to a content type.
// Images only. SVG is deliberately NOT allowed: it can carry script and would be served from our origin.

export const IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}

const EXT_TO_TYPE: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
}

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024

/** Content type for a stored file name, judged by its extension. Undefined = not a servable image. */
export const typeForName = (name: string): string | undefined => EXT_TO_TYPE[name.split('.').pop()?.toLowerCase() ?? '']

/** `<12 hex>-<slug>.<ext>`. The only shape the mock ever writes, so it is also the only shape the route serves. */
export const STORED_NAME = /^[a-f0-9]{12}-[a-z0-9][a-z0-9._-]{0,80}\.(png|jpg|webp|gif|avif)$/

/** Lowercase, ascii, no path separators, no leading dots; extension taken from the content type, not the user's file name. */
export function safeBaseName(name: string, ext: string): string {
  const base = name.replace(/\.[a-z0-9]{1,5}$/i, '') // drop whatever extension the user supplied
  const slug = base.normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/\.{2,}/g, '.').replace(/^[-._]+|[-._]+$/g, '').toLowerCase().slice(0, 60)
  return `${slug || 'image'}.${ext}`
}

/** Light magic-number check so a renamed .exe or .html cannot be stored as "image/png". */
export function looksLikeImage(data: Uint8Array, contentType: string): boolean {
  const at = (i: number) => data[i]
  const ascii = (from: number, s: string) => [...s].every((c, i) => at(from + i) === c.charCodeAt(0))
  switch (contentType) {
    case 'image/png': return data.length > 8 && at(0) === 0x89 && ascii(1, 'PNG')
    case 'image/jpeg': return data.length > 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff
    case 'image/gif': return data.length > 6 && ascii(0, 'GIF8')
    case 'image/webp': return data.length > 12 && ascii(0, 'RIFF') && ascii(8, 'WEBP')
    case 'image/avif': return data.length > 12 && ascii(4, 'ftyp')
    default: return false
  }
}
