'use server'

// Account-page mutations. Each action re-checks the session itself (never trust the page that rendered the form).
// They return serializable results; the client calls router.refresh() after success.
import { getAuth, getDb } from '@/lib/services'
import type { Auth, Db } from '@/lib/services'
import type { Address, User } from '@/lib/types'
import type { FormState } from '../_lib/form-state'
import { field, isPhone } from '../_lib/validate'

const MAX_ADDRESSES = 5
const SIGNED_OUT: FormState = { error: 'Your session has expired. Please sign in again.' }

async function context(): Promise<{ user: User; db: Db; auth: Auth } | null> {
  const auth = await getAuth()
  const session = await auth.getSession()
  if (!session) return null
  const db = await getDb()
  const user = await db.getUser(session.userId)
  return user ? { user, db, auth } : null
}

const sameAddress = (a: Pick<Address, 'line1' | 'city' | 'state'>, b: Pick<Address, 'line1' | 'city' | 'state'>) =>
  [a.line1, a.city, a.state].map(s => s.trim().toLowerCase()).join('|') === [b.line1, b.city, b.state].map(s => s.trim().toLowerCase()).join('|')

export async function saveProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await context()
  if (!ctx) return SIGNED_OUT
  const name = field(formData, 'name', 80)
  if (name.length < 2) return { fieldErrors: { name: 'Enter your full name.' }, values: { name } }
  await ctx.db.saveUser({ ...ctx.user, name })
  return { ok: true, message: 'Profile saved.', values: { name } }
}

function readAddress(formData: FormData) {
  return {
    line1: field(formData, 'line1', 120),
    line2: field(formData, 'line2', 120),
    city: field(formData, 'city', 80),
    state: field(formData, 'state', 80),
    country: field(formData, 'country', 60),
    phone: field(formData, 'phone', 24),
  }
}

function validateAddress(values: ReturnType<typeof readAddress>): Record<string, string> {
  const fieldErrors: Record<string, string> = {}
  if (values.line1.length < 3) fieldErrors.line1 = 'Enter the street address.'
  if (values.city.length < 2) fieldErrors.city = 'Enter the city or town.'
  if (values.state.length < 2) fieldErrors.state = 'Enter the state or region.'
  if (values.country.length < 2) fieldErrors.country = 'Choose a country.'
  if (values.phone && !isPhone(values.phone)) fieldErrors.phone = 'Enter a valid phone number.'
  return fieldErrors
}

const toAddress = (values: ReturnType<typeof readAddress>): Address => ({
  line1: values.line1,
  ...(values.line2 ? { line2: values.line2 } : {}),
  city: values.city,
  state: values.state,
  country: values.country,
  ...(values.phone ? { phone: values.phone } : {}),
})

export async function addAddressAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await context()
  if (!ctx) return SIGNED_OUT
  const values = {
    line1: field(formData, 'line1', 120),
    line2: field(formData, 'line2', 120),
    city: field(formData, 'city', 80),
    state: field(formData, 'state', 80),
    country: field(formData, 'country', 60),
    phone: field(formData, 'phone', 24),
  }
  const fieldErrors: Record<string, string> = {}
  if (values.line1.length < 3) fieldErrors.line1 = 'Enter the street address.'
  if (values.city.length < 2) fieldErrors.city = 'Enter the city or town.'
  if (values.state.length < 2) fieldErrors.state = 'Enter the state or region.'
  if (values.country.length < 2) fieldErrors.country = 'Choose a country.'
  if (values.phone && !isPhone(values.phone)) fieldErrors.phone = 'Enter a valid phone number.'
  if (ctx.user.addresses.some(a => sameAddress(a, values))) fieldErrors.line1 = 'You have already saved this address.'
  if (Object.keys(fieldErrors).length) return { fieldErrors, values }
  if (ctx.user.addresses.length >= MAX_ADDRESSES) return { error: `You can save up to ${MAX_ADDRESSES} addresses. Remove one to add another.`, values }

  const address: Address = {
    line1: values.line1,
    ...(values.line2 ? { line2: values.line2 } : {}),
    city: values.city,
    state: values.state,
    country: values.country,
    ...(values.phone ? { phone: values.phone } : {}),
  }
  await ctx.db.saveUser({ ...ctx.user, addresses: [...ctx.user.addresses, address] })
  return { ok: true, message: 'Address saved.' }
}

/** Addresses have no id, so removal is by position, guarded by the street line to catch a stale list. */
function pick(user: User, formData: FormData): number {
  const index = Number(formData.get('index'))
  const line1 = field(formData, 'line1', 120)
  return Number.isInteger(index) && index >= 0 && user.addresses[index]?.line1 === line1 ? index : -1
}

export async function removeAddressAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await context()
  if (!ctx) return SIGNED_OUT
  const index = pick(ctx.user, formData)
  if (index < 0) return { error: 'Your address list changed. Refresh the page and try again.' }
  await ctx.db.saveUser({ ...ctx.user, addresses: ctx.user.addresses.filter((_, i) => i !== index) })
  return { ok: true, message: 'Address removed.' }
}

export async function defaultAddressAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await context()
  if (!ctx) return SIGNED_OUT
  const index = pick(ctx.user, formData)
  if (index < 0) return { error: 'Your address list changed. Refresh the page and try again.' }
  const chosen = ctx.user.addresses[index]
  await ctx.db.saveUser({ ...ctx.user, addresses: [chosen, ...ctx.user.addresses.filter((_, i) => i !== index)] })
  return { ok: true, message: 'Default address updated.' }
}

/** Edit in place: the address keeps its position (so a default stays the default). `index` + `originalLine1` guard against a stale list. */
export async function updateAddressAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await context()
  if (!ctx) return SIGNED_OUT
  const index = Number(formData.get('index'))
  const original = field(formData, 'originalLine1', 120)
  if (!Number.isInteger(index) || index < 0 || ctx.user.addresses[index]?.line1 !== original) return { error: 'Your address list changed. Refresh the page and try again.' }
  const values = readAddress(formData)
  const fieldErrors = validateAddress(values)
  if (ctx.user.addresses.some((a, i) => i !== index && sameAddress(a, values))) fieldErrors.line1 = 'You have already saved this address.'
  if (Object.keys(fieldErrors).length) return { fieldErrors, values }
  await ctx.db.saveUser({ ...ctx.user, addresses: ctx.user.addresses.map((a, i) => (i === index ? toAddress(values) : a)) })
  return { ok: true, message: 'Address updated.' }
}

export async function sendResetLinkAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  const ctx = await context()
  if (!ctx) return SIGNED_OUT
  if (ctx.user.provider === 'google') return { error: 'You sign in with Google, so there is no Belluxe password to reset. Manage it in your Google account.' }
  try {
    await ctx.auth.requestPasswordReset(ctx.user.email)
  } catch (err) {
    console.error('[account] password reset request failed', err)
    return { error: 'We could not send the reset link right now. Please try again shortly.' }
  }
  return { ok: true, message: `We sent a reset link to ${ctx.user.email}.` }
}
