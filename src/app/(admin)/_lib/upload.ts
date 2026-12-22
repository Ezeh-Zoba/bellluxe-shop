// Server-only. Validates an uploaded image by size, declared MIME type AND magic bytes (never by file name alone),
// so a script or HTML file renamed to .png is refused.
import { UPLOAD_MAX_BYTES } from './shared'

export type ImageKind = { mime: string; ext: string }

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to))

/** Detects the real image format from the first bytes of the file. Returns null for anything that is not a supported image. */
export function sniffImage(b: Uint8Array): ImageKind | null {
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 4) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return { mime: 'image/png', ext: 'png' }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' }
  if (b.length >= 6 && (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a')) return { mime: 'image/gif', ext: 'gif' }
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' }
  if (b.length >= 16 && ascii(b, 4, 8) === 'ftyp') {
    // ISO base media file: the brand (and compatible brands) must say AVIF.
    const brands = ascii(b, 8, Math.min(b.length, 72))
    if (/avif|avis/.test(brands)) return { mime: 'image/avif', ext: 'avif' }
  }
  return null
}

const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif'])

/** File name used in storage: safe characters only, a random prefix so names never collide or get guessed. */
export function storageName(original: string, ext: string): string {
  const base = original.replace(/\.[^.]*$/, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'image'
  return `${crypto.randomUUID().slice(0, 8)}-${base}.${ext}`
}

export type ValidImage = { name: string; contentType: string; data: Uint8Array }

type FileLike = { name?: string; size: number; type: string; arrayBuffer(): Promise<ArrayBuffer> }
/** Duck-typed: the File class can differ between the server runtime and the body parser, so `instanceof File` is unreliable. */
const isFileLike = (v: unknown): v is FileLike =>
  typeof v === 'object' && v !== null && typeof (v as FileLike).arrayBuffer === 'function' && typeof (v as FileLike).size === 'number' && typeof (v as FileLike).type === 'string'

export async function readImage(file: unknown): Promise<{ ok: true; image: ValidImage } | { ok: false; error: string }> {
  if (!isFileLike(file)) return { ok: false, error: 'Choose an image file.' }
  const fileName = typeof file.name === 'string' ? file.name : ''
  const label = fileName ? `“${fileName.slice(0, 60)}”` : 'This file'
  if (file.size === 0) return { ok: false, error: `${label} is empty.` }
  if (file.size > UPLOAD_MAX_BYTES) return { ok: false, error: `${label} is larger than 5 MB.` }
  if (!ALLOWED.has(file.type)) return { ok: false, error: `${label} is not a PNG, JPG, WebP, AVIF or GIF image.` }
  const data = new Uint8Array(await file.arrayBuffer())
  if (data.byteLength > UPLOAD_MAX_BYTES) return { ok: false, error: `${label} is larger than 5 MB.` }
  const kind = sniffImage(data)
  if (!kind) return { ok: false, error: `${label} does not look like a real image. Export it again as PNG, JPG, WebP, AVIF or GIF.` }
  if (kind.mime !== file.type) return { ok: false, error: `${label} says it is ${file.type} but its contents are ${kind.mime}. Export it again.` }
  return { ok: true, image: { name: storageName(fileName, kind.ext), contentType: kind.mime, data } }
}
