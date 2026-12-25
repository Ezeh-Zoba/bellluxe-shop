// Firebase Web SDK, browser only. Public config only (NEXT_PUBLIC_*): never put a server secret here.
// The SDK is imported dynamically so it is not in the bundle until someone actually presses "Continue with Google".
// NEXT_PUBLIC_* values must be referenced literally so Next can inline them at build time.

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
}

/** True when the Firebase web config is present. When false the mock Google sign-in is used. */
export const firebaseClientConfigured = Boolean(config.apiKey)

export type GoogleIdTokenResult = { ok: true; idToken: string } | { ok: false; error: string; cancelled?: boolean }

const MESSAGES: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.',
  'auth/network-request-failed': 'Network problem. Check your connection and try again.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/account-exists-with-different-credential': 'An account already exists with this email. Sign in with your password instead.',
  'auth/user-disabled': 'This account has been disabled. Contact us if you think that is a mistake.',
  'auth/unauthorized-domain': 'Google sign-in is not enabled for this website address yet.',
  'auth/operation-not-allowed': 'Google sign-in is not enabled yet.',
}

type Loaded = { auth: import('firebase/auth').Auth; provider: import('firebase/auth').GoogleAuthProvider; signInWithPopup: typeof import('firebase/auth').signInWithPopup }
let loaded: Loaded | null = null
let loading: Promise<Loaded> | null = null

/** Downloads and prepares the Firebase SDK. Idempotent. */
function load(): Promise<Loaded> {
  loading ??= (async () => {
    const [{ getApp, getApps, initializeApp }, { getAuth, GoogleAuthProvider, signInWithPopup }] = await Promise.all([import('firebase/app'), import('firebase/auth')])
    const app = getApps().length ? getApp() : initializeApp(config)
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    loaded = { auth: getAuth(app), provider, signInWithPopup }
    return loaded
  })()
  loading.catch(() => { loading = null }) // a failed download can be retried
  return loading
}

/**
 * Call this as soon as a sign-in form appears (and on hover or focus of the Google button). Browsers only allow a popup that
 * opens straight from the click; if the SDK were downloaded after the click, the popup would be blocked and the shopper
 * would have to press the button a second time. With the SDK already loaded, getGoogleIdToken opens the popup immediately.
 */
export function preloadGoogleSignIn(): void {
  if (firebaseClientConfigured && !loaded) void load().catch(() => {})
}

/** Opens the Google popup through Firebase Auth and returns a Firebase ID token for the server to verify. */
export async function getGoogleIdToken(): Promise<GoogleIdTokenResult> {
  try {
    // When preloaded, signInWithPopup is called synchronously from the click, which is what keeps the popup from being blocked.
    const ready = loaded ?? (await load())
    const cred = await ready.signInWithPopup(ready.auth, ready.provider)
    return { ok: true, idToken: await cred.user.getIdToken() }
  } catch (err) {
    const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : ''
    // Closing the popup, or opening a second one, is not an error worth shouting about.
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { ok: false, cancelled: true, error: 'Google sign-in was closed before it finished.' }
    }
    return { ok: false, error: MESSAGES[code] ?? 'Google sign-in did not complete. Please try again.' }
  }
}
