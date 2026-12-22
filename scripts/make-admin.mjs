// One-off: make an existing Firebase user a store admin.
//
//   node --env-file=.env.local scripts/make-admin.mjs you@your-domain.com
//
// 1. Sign up on the site first (Create account, or Continue with Google) so the user exists.
// 2. Run this. It sets the custom claim { role: 'admin' } and, if the user document exists, its role too.
// 3. Sign out and back in: the claim is read from the session cookie created at sign-in.
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const email = (process.argv[2] ?? '').trim().toLowerCase()
if (!email.includes('@')) {
  console.error('Usage: node --env-file=.env.local scripts/make-admin.mjs you@your-domain.com')
  process.exit(1)
}
const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail, FIREBASE_PRIVATE_KEY: key } = process.env
if (!projectId || !clientEmail || !key) {
  console.error('Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY in .env.local first.')
  process.exit(1)
}
const app = getApps()[0] ?? initializeApp({ credential: cert({ projectId, clientEmail, privateKey: key.replace(/\\n/g, '\n') }) })

let user
try {
  user = await getAuth(app).getUserByEmail(email)
} catch (err) {
  if (err?.code === 'auth/user-not-found') {
    console.error(`No Firebase user with the email ${email}. Sign up on the site with that email first, then run this again.`)
    process.exit(1)
  }
  throw err
}
await getAuth(app).setCustomUserClaims(user.uid, { role: 'admin' })
const doc = getFirestore(app).collection('users').doc(user.uid)
if ((await doc.get()).exists) await doc.update({ role: 'admin' })
await getAuth(app).revokeRefreshTokens(user.uid) // forces a fresh sign-in, so the new claim is picked up
console.log(`${email} (${user.uid}) is now an admin. Sign out and back in on the site.`)
