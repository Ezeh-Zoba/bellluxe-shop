// LIVE Storage adapter: Firebase Storage (a Google Cloud Storage bucket) through firebase-admin.
// SKELETON: written and type-checked, but NOT connected and never run against a real project.
//
// There is no honest way to do this without the SDK: the GCS JSON upload API needs an OAuth2 access
// token minted from the service account, which is exactly what firebase-admin does for us. So, like
// db/firestore.ts, every call funnels through storageBucket() in ../db/firebase-admin, which throws
// `Firebase not connected: ...` until that one function is implemented (checklist step 10 at the top
// of ../db/firebase-admin.ts).
//
// Connect it:
//   1. pnpm add firebase-admin  (once, shared with DATA_MODE / AUTH_MODE)
//   2. Firebase console -> Storage -> Get started. Note the bucket name
//      (<project-id>.firebasestorage.app, or <project-id>.appspot.com on older projects).
//   3. FIREBASE_STORAGE_BUCKET=<bucket name>   (server-only; NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET is the same value for the browser SDK)
//   4. Make uploaded product images publicly readable. Google Cloud console -> Cloud Storage -> your
//      bucket -> Permissions -> Grant access -> principal `allUsers`, role `Storage Object Viewer`.
//      Writes stay server-only: the Admin SDK ignores Storage rules, and the Storage rules should say
//      `allow write: if false`.
//   5. Implement storageBucket() in ../db/firebase-admin.ts (snippet in that file), set STORAGE_MODE=live.
//
// Objects are stored as products/<random>-<safe name> and served from
// https://storage.googleapis.com/<bucket>/<path>. Put Firebase App Hosting / a CDN or a custom domain
// in front of it later if you want, the stored URLs are the only thing that would change.
import { randomBytes } from 'node:crypto'
import type { Storage } from '../contracts'
import { notConnected, storageBucket } from '../db/firebase-admin'
import { IMAGE_TYPES, MAX_UPLOAD_BYTES, looksLikeImage, safeBaseName } from './shared'

const bucketName = () => {
  const name = process.env.FIREBASE_STORAGE_BUCKET
  if (!name) throw notConnected('FIREBASE_STORAGE_BUCKET is not set (Firebase console -> Storage -> bucket name)')
  return name
}

const firebaseStorage: Storage = {
  async put({ name, contentType, data }) {
    const type = contentType.toLowerCase().split(';')[0].trim()
    const ext = IMAGE_TYPES[type]
    if (!ext) throw new Error('Unsupported file type. Upload a PNG, JPG, WebP, GIF or AVIF image.')
    if (data.byteLength === 0) throw new Error('The file is empty.')
    if (data.byteLength > MAX_UPLOAD_BYTES) throw new Error(`The file is too large (max ${MAX_UPLOAD_BYTES / 1024 / 1024} MB).`)
    if (!looksLikeImage(data, type)) throw new Error('That file does not look like a real image.')

    const bucket = bucketName()
    const objectPath = `products/${randomBytes(6).toString('hex')}-${safeBaseName(name, ext)}`
    const file = (await storageBucket()).file(objectPath)
    await file.save(data, {
      contentType: type,
      resumable: false, // single request is fine below 8 MB
      metadata: { cacheControl: 'public, max-age=31536000, immutable' }, // the name is unique, so it never changes
    })
    return { url: `https://storage.googleapis.com/${bucket}/${objectPath}` }
  },
}

export default firebaseStorage
