// Recovery: remove an admin's two-step sign-in (authenticator app) so they can enrol again.
//
//   node --env-file=.env.local scripts/reset-admin-2fa.mjs you@your-domain.com
//
// Use it when an admin lost their phone AND their recovery codes, or after rotating SESSION_SECRET (stored authenticator
// secrets are encrypted with a key derived from it and become unreadable). It deletes the totp* fields from that user's
// document in the Firestore `users` collection. Nothing else changes: the account, role and password stay as they are.
// The next time that admin opens /admin they sign in as usual and are taken through set-up again (a new secret, new
// recovery codes). Any "bl_mfa" proof cookie issued before the reset stops working.
// Live Firestore only: the mock database is cleared by deleting .data/mock-db.json (dev) or with the e2e helper.
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const email = (process.argv[2] ?? '').trim().toLowerCase()
if (!email.includes('@')) {
  console.error('Usage: node --env-file=.env.local scripts/reset-admin-2fa.mjs you@your-domain.com')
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
    console.error(`No Firebase user with the email ${email}.`)
    process.exit(1)
  }
  throw err
}
const doc = getFirestore(app).collection('users').doc(user.uid)
const snap = await doc.get()
if (!snap.exists) {
  console.error(`${email} has no user document, so there is no two-step sign-in to reset.`)
  process.exit(1)
}
const FIELDS = ['totpSecret', 'totpEnabledAt', 'totpLastStep', 'totpRecoveryHashes', 'totpFailCount', 'totpFailAt', 'totpLockedUntil']
await doc.update(Object.fromEntries(FIELDS.map(f => [f, FieldValue.delete()])))
console.log(`Two-step sign-in removed for ${email} (${user.uid}). They will be asked to set it up again at their next admin sign-in.`)
