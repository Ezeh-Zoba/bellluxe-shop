// Service factory. One env var per service picks the adapter. Default: mock.
// Going live = add credentials, flip the var. No UI changes.
import type { Db, Auth, Payments, Mail, Storage, Mode } from './contracts'

export type { Db, Auth, Payments, Mail, Storage, Mode }

const mode = (v: string | undefined): Mode => (v === 'live' ? 'live' : 'mock')

export const modes = {
  data: mode(process.env.DATA_MODE),
  auth: mode(process.env.AUTH_MODE),
  payments: mode(process.env.PAYMENTS_MODE),
  mail: mode(process.env.MAIL_MODE),
  storage: mode(process.env.STORAGE_MODE),
}

// Adapters are loaded lazily so live SDKs are never bundled/imported in mock mode.
const cache: Record<string, unknown> = {}
const load = async <T>(key: string, m: Mode, mock: () => Promise<{ default: T }>, live: () => Promise<{ default: T }>): Promise<T> =>
  ((cache[key] ??= (await (m === 'live' ? live() : mock())).default) as T)

export const getDb = () => load<Db>('db', modes.data, () => import('./db/mock'), () => import('./db/firestore'))
export const getAuth = () => load<Auth>('auth', modes.auth, () => import('./auth/mock'), () => import('./auth/firebase'))
export const getPayments = () => load<Payments>('pay', modes.payments, () => import('./payments/mock'), () => import('./payments/paystack'))
export const getMail = () => load<Mail>('mail', modes.mail, () => import('./mail/mock'), () => import('./mail/mailtrap'))

export const getStorage = () => load<Storage>('storage', modes.storage, () => import('./storage/mock'), () => import('./storage/firebase'))

/** Used by the production guard and the /dev banner. */
export const mockedServices = () => Object.entries(modes).filter(([, v]) => v === 'mock').map(([k]) => k)

/**
 * Mode-aware webhook signature check (Paystack HMAC when live, the mock checkout's header when mock).
 * parseWebhook() returns null for BOTH a bad signature and a valid-but-unhandled event; call this first
 * when the route must answer 401 for the former and 200 for the latter.
 */
export const isValidWebhookSignature = async (rawBody: string, signature: string | null | undefined): Promise<boolean> =>
  modes.payments === 'live'
    ? (await import('./payments/paystack')).isValidPaystackSignature(rawBody, signature)
    : (await import('./payments/mock')).isValidMockSignature(rawBody, signature)
