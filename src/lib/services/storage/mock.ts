// MOCK Storage adapter. Files go to .data/uploads/ when the disk is writable (local dev), otherwise
// they are kept in a globalThis map (serverless / read-only disks: lost on restart and NOT shared
// between instances, so a mock deployment is for demos only). Either way the returned URL is
// /api/uploads/<name>, served by src/app/api/uploads/[name]/route.ts.
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Storage } from '../contracts'
import { dataPath, persistEnabled } from '../db/persist'
import { IMAGE_TYPES, MAX_UPLOAD_BYTES, STORED_NAME, looksLikeImage, safeBaseName } from './shared'

const MAX_IN_MEMORY = 60 // keep the fallback map bounded
const g = globalThis as typeof globalThis & { __belluxeMockUploads?: Map<string, Uint8Array> }
const memory = () => (g.__belluxeMockUploads ??= new Map<string, Uint8Array>())

const dir = () => dataPath('uploads')

/** Bytes of a stored upload, or null. Rejects any name that is not exactly what put() would have produced. */
export async function readUpload(name: string): Promise<Uint8Array | null> {
  if (!STORED_NAME.test(name)) return null
  const held = memory().get(name)
  if (held) return held
  try {
    return new Uint8Array(await fs.promises.readFile(path.join(dir(), name)))
  } catch {
    return null
  }
}

const mockStorage: Storage = {
  async put({ name, contentType, data }) {
    const type = contentType.toLowerCase().split(';')[0].trim()
    const ext = IMAGE_TYPES[type]
    if (!ext) throw new Error('Unsupported file type. Upload a PNG, JPG, WebP, GIF or AVIF image.')
    if (data.byteLength === 0) throw new Error('The file is empty.')
    if (data.byteLength > MAX_UPLOAD_BYTES) throw new Error(`The file is too large (max ${MAX_UPLOAD_BYTES / 1024 / 1024} MB).`)
    if (!looksLikeImage(data, type)) throw new Error('That file does not look like a real image.')

    const stored = `${randomBytes(6).toString('hex')}-${safeBaseName(name, ext)}`
    let onDisk = false
    if (persistEnabled()) {
      try {
        await fs.promises.mkdir(dir(), { recursive: true })
        await fs.promises.writeFile(path.join(dir(), stored), data)
        onDisk = true
      } catch {
        // read-only or locked disk: fall through to memory
      }
    }
    if (!onDisk) {
      const mem = memory()
      mem.set(stored, data)
      if (mem.size > MAX_IN_MEMORY) mem.delete(mem.keys().next().value as string)
    }
    return { url: `/api/uploads/${stored}` }
  },
}

export default mockStorage
