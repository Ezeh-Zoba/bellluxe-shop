// The single place where firebase-admin gets connected. The three live adapters (db/firestore.ts,
// auth/firebase.ts, storage/firebase.ts) get their Firebase handles from here. It is connected
// (the functions at the bottom); what is left is the console setup and the environment variables.
//
// The adapters are written against the small structural types below, which a real Firestore /
// Auth / Storage instance satisfies. The steps below are the original checklist, kept for the
// console part; steps 1 and 6 are done.
//
// ============================================================================
// CONNECT FIREBASE: do these in order (screens and extras: docs/going-live.md)
// ============================================================================
//  1. Install the SDKs:            pnpm add firebase-admin firebase
//       - firebase-admin: this server code.   - firebase: the browser SDK the login page
//         needs for "Continue with Google" (signInWithPopup) and to read the ID token.
//  2. Firebase console -> create the project, add a Web app (gives the NEXT_PUBLIC_* values).
//  3. Authentication -> Sign-in method: enable Google and Email/Password.
//     Authentication -> Settings -> Authorized domains: add localhost, your *.vercel.app
//     preview domain and the production domain.
//  4. Firestore Database -> Create database in production mode. Pick a region close to your
//     customers; it cannot be changed later. Publish the rules from db/firestore.ts.
//  5. Project settings -> Service accounts -> Generate new private key. From the JSON set:
//       FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY   (server-only)
//     and from the Web app config: NEXT_PUBLIC_FIREBASE_API_KEY, _AUTH_DOMAIN, _PROJECT_ID,
//     _STORAGE_BUCKET, _APP_ID. On Vercel paste FIREBASE_PRIVATE_KEY with its \n sequences
//     intact (the snippet below turns them back into newlines).
//  6. Replace the bodies of firestore() and adminAuth() below with the snippet in this comment.
//  7. Make yourself an admin (one-off script or REPL):
//       await getAuth().setCustomUserClaims(uid, { role: 'admin' })
//     then sign out and back in so the new claim lands in your session cookie.
//  8. Copy the mock catalog into Firestore (one-off seed script, see docs/going-live.md) and
//     set counters/orders to { last: <highest existing order number> }.
//  9. Set DATA_MODE=live and AUTH_MODE=live, redeploy, and walk the smoke test in docs/going-live.md.
// 10. Uploads (STORAGE_MODE=live, storage/firebase.ts): Firebase console -> Storage -> Get started
//     (same project; the default bucket is <project-id>.firebasestorage.app, or .appspot.com on older
//     projects). Set FIREBASE_STORAGE_BUCKET to that name. Make the product-image folder publicly
//     readable: Google Cloud console -> Cloud Storage -> the bucket -> Permissions -> grant
//     "Storage Object Viewer" to allUsers (or publish Storage rules allowing read on /products/**
//     and denying all writes: the server writes with the Admin SDK, which ignores rules).
//     Then implement storageBucket() below (one extra line in the snippet).
//
// Snippet for step 6 (the whole file body once firebase-admin is installed):
//
//   import { cert, getApps, initializeApp } from 'firebase-admin/app'
//   import { getAuth } from 'firebase-admin/auth'
//   import { getFirestore } from 'firebase-admin/firestore'
//   import { getStorage } from 'firebase-admin/storage'
//
//   const app = () =>
//     getApps()[0] ??
//     initializeApp({
//       credential: cert({
//         projectId: process.env.FIREBASE_PROJECT_ID,
//         clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
//         privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
//       }),
//     })
//
//   export const firestore = async (): Promise<FirestoreLike> => getFirestore(app())
//   export const adminAuth = async (): Promise<AdminAuthLike> => getAuth(app())
//   export const storageBucket = async (): Promise<StorageBucketLike> =>
//     getStorage(app()).bucket(process.env.FIREBASE_STORAGE_BUCKET)
//   (also add storageBucket: process.env.FIREBASE_STORAGE_BUCKET to the initializeApp({...}) options)

/** Thrown by every live Firebase code path until the connection above is made. */
export class FirebaseNotConnectedError extends Error {
  constructor(what: string) {
    super(`Firebase not connected: ${what}`)
    this.name = 'FirebaseNotConnectedError'
  }
}

const SERVER_ENV = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'] as const

export function notConnected(what: string): FirebaseNotConnectedError {
  const missing = SERVER_ENV.filter(name => !process.env[name])
  const env = missing.length ? ` Missing environment variables: ${missing.join(', ')}.` : ''
  return new FirebaseNotConnectedError(`${what} (follow the checklist at the top of src/lib/services/db/firebase-admin.ts).${env}`)
}

// ---------------------------------------------------------------------------
// The slice of the Firestore Admin API that db/firestore.ts uses
// ---------------------------------------------------------------------------
export interface FsSnapshot { exists: boolean; data(): unknown }
export interface FsDocRef {
  get(): Promise<FsSnapshot>
  set(data: object): Promise<unknown>
  delete(): Promise<unknown>
}
export interface FsQuery {
  where(field: string, op: '==', value: unknown): FsQuery
  limit(n: number): FsQuery
  get(): Promise<{ docs: { data(): unknown }[] }>
}
export interface FsCollection extends FsQuery { doc(id: string): FsDocRef }
export interface FsTransaction {
  get(ref: FsDocRef): Promise<FsSnapshot>
  set(ref: FsDocRef, data: object): unknown
  update(ref: FsDocRef, data: object): unknown
}
export interface FirestoreLike {
  collection(name: string): FsCollection
  runTransaction<T>(fn: (tx: FsTransaction) => Promise<T>): Promise<T>
}

// ---------------------------------------------------------------------------
// The slice of the Firebase Admin Auth API that auth/firebase.ts uses
// ---------------------------------------------------------------------------
export interface DecodedClaims {
  uid: string
  email?: string
  name?: string
  /** Google profile picture URL, present for Google sign-ins. */
  picture?: string
  email_verified?: boolean
  /** Custom claim: set to 'admin' for staff. Absent means customer. */
  role?: string
}
export interface AdminAuthLike {
  verifyIdToken(idToken: string, checkRevoked?: boolean): Promise<DecodedClaims>
  verifySessionCookie(cookie: string, checkRevoked?: boolean): Promise<DecodedClaims>
  createSessionCookie(idToken: string, options: { expiresIn: number }): Promise<string>
  createUser(properties: { email: string; password: string; displayName?: string }): Promise<{ uid: string }>
  generatePasswordResetLink(email: string, settings?: { url: string }): Promise<string>
  generateEmailVerificationLink(email: string, settings?: { url: string }): Promise<string>
  getUser(uid: string): Promise<{ uid: string; emailVerified: boolean; providerData?: { providerId: string }[] }>
  revokeRefreshTokens(uid: string): Promise<void>
  setCustomUserClaims(uid: string, claims: object | null): Promise<void>
}

// ---------------------------------------------------------------------------
// The slice of the Cloud Storage bucket API that storage/firebase.ts uses
// ---------------------------------------------------------------------------
export interface StorageFileLike {
  save(data: Uint8Array, options: { contentType: string; resumable?: boolean; metadata?: { cacheControl?: string } }): Promise<unknown>
}
export interface StorageBucketLike {
  name: string
  file(path: string): StorageFileLike
}

// ---------------------------------------------------------------------------
// The real connection. firebase-admin is imported lazily, so mock mode never loads it.
// ---------------------------------------------------------------------------

/** The one initialised Admin app, shared by Firestore, Auth and Storage (and by hot reloads in dev). */
async function app() {
  const missing = SERVER_ENV.filter(name => !process.env[name])
  if (missing.length) throw notConnected('the service account is incomplete')
  const { cert, getApps, initializeApp } = await import('firebase-admin/app')
  return getApps()[0] ?? initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      // Env files and Vercel store the key on one line with literal \n sequences.
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || undefined,
  })
}

export async function firestore(): Promise<FirestoreLike> {
  const { getFirestore } = await import('firebase-admin/firestore')
  const db = getFirestore(await app())
  // Documents hold plain objects, and optional fields are often `undefined`: store them as absent instead of failing.
  try { db.settings({ ignoreUndefinedProperties: true }) } catch { /* settings() may only run once per instance */ }
  return db as unknown as FirestoreLike
}

export async function adminAuth(): Promise<AdminAuthLike> {
  const { getAuth } = await import('firebase-admin/auth')
  return getAuth(await app()) as unknown as AdminAuthLike
}

export async function storageBucket(): Promise<StorageBucketLike> {
  if (!process.env.FIREBASE_STORAGE_BUCKET) throw notConnected('FIREBASE_STORAGE_BUCKET is not set')
  const { getStorage } = await import('firebase-admin/storage')
  return getStorage(await app()).bucket(process.env.FIREBASE_STORAGE_BUCKET) as unknown as StorageBucketLike
}
