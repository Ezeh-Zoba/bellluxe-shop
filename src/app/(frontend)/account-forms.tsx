'use client'

// Interactive parts of /account: profile name, address book (add / make default / remove), password reset link.
// Each form posts to a server action in _actions/account.ts, shows inline errors, and refreshes the page on success.
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useRef, useState } from 'react'
import { FormNotice, SelectField, TextField, useFocusFirstInvalid } from '@/components/form-fields'
import { COUNTRIES, NIGERIAN_STATES } from '@/components/geo'
import { outline, plain, primary } from '@/components/ui'
import type { Address } from '@/lib/types'
import { addAddressAction, defaultAddressAction, removeAddressAction, saveProfileAction, sendResetLinkAction } from './_actions/account'

/* ---------- profile ---------- */

export function ProfileForm({ name, email, provider, since }: { name: string; email: string; provider: 'password' | 'google'; since: string }) {
  const router = useRouter()
  const [state, action, pending] = useActionState(saveProfileAction, null)
  const form = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(form, state?.fieldErrors)
  useEffect(() => { if (state?.ok) router.refresh() }, [state, router])
  return <form ref={form} action={action} noValidate className="grid gap-4 sm:max-w-md">
    {state?.error && <FormNotice kind="error">{state.error}</FormNotice>}
    {state?.ok && state.message && <FormNotice kind="success">{state.message}</FormNotice>}
    <TextField name="name" label="Full name" autoComplete="name" defaultValue={state?.values?.name ?? name} error={state?.fieldErrors?.name} />
    <TextField name="email" label="Email" type="email" value={email} readOnly hint="Your email is your sign-in, so it cannot be changed here." />
    <p className="text-sm text-muted" style={plain}>Signed in with {provider === 'google' ? 'Google' : 'email and password'}{since ? ` · Member since ${since}` : ''}</p>
    <div><button type="submit" disabled={pending} className={primary}>{pending ? 'Saving…' : 'Save changes'}</button></div>
  </form>
}

/* ---------- addresses ---------- */

function AddressRow({ address, index }: { address: Address; index: number }) {
  const router = useRouter()
  const [removeState, remove, removing] = useActionState(removeAddressAction, null)
  const [defaultState, makeDefault, settingDefault] = useActionState(defaultAddressAction, null)
  const [confirming, setConfirming] = useState(false)
  useEffect(() => { if (removeState?.ok || defaultState?.ok) router.refresh() }, [removeState, defaultState, router])
  const hidden = <><input type="hidden" name="index" value={index} /><input type="hidden" name="line1" value={address.line1} /></>
  const error = removeState?.error ?? defaultState?.error
  return <li className={`min-w-0 rounded-3xl border bg-paper p-4 sm:p-5 ${index === 0 ? 'border-ink' : 'border-line'}`}>
    <div className="flex flex-wrap items-center gap-2">
      <p className="font-display text-sm uppercase">{index === 0 ? 'Default address' : `Address ${index + 1}`}</p>
      {index === 0 && <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] tracking-wider text-paper">Default</span>}
    </div>
    <p className="mt-2 break-words text-sm leading-relaxed" style={plain}>
      {address.line1}{address.line2 ? `, ${address.line2}` : ''}<br />
      {address.city}, {address.state}<br />
      {address.country}
      {address.phone && <><br /><span className="text-muted">{address.phone}</span></>}
    </p>
    {error && <div className="mt-3"><FormNotice kind="error">{error}</FormNotice></div>}
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {index > 0 && <form action={makeDefault}>{hidden}<button type="submit" disabled={settingDefault} className={`${outline} min-h-10 px-4`}>{settingDefault ? 'Updating…' : 'Make default'}</button></form>}
      {confirming
        ? <form action={remove} className="flex flex-wrap items-center gap-2">{hidden}<span className="text-sm text-muted" style={plain}>Remove this address?</span><button type="submit" disabled={removing} className="font-display inline-flex min-h-10 items-center rounded-full bg-danger px-4 text-sm uppercase text-paper disabled:opacity-60">{removing ? 'Removing…' : 'Yes, remove'}</button><button type="button" onClick={() => setConfirming(false)} className={`${outline} min-h-10 px-4`}>Keep</button></form>
        : <button type="button" onClick={() => setConfirming(true)} className="min-h-10 rounded-full px-3 text-sm text-muted underline underline-offset-4 hover:text-danger">Remove</button>}
    </div>
  </li>
}

function AddAddressForm({ onDone, defaultCountry = 'Nigeria' }: { onDone: () => void; defaultCountry?: string }) {
  const router = useRouter()
  const [state, action, pending] = useActionState(addAddressAction, null)
  const form = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(form, state?.fieldErrors)
  useEffect(() => { if (state?.ok) { router.refresh(); onDone() } }, [state, router, onDone])
  const v = state?.values
  const fe = state?.fieldErrors
  return <form ref={form} action={action} noValidate className="grid gap-4 rounded-3xl border border-line bg-paper p-4 sm:p-6">
    <h3 className="font-editorial text-xl">New address</h3>
    {state?.error && <FormNotice kind="error">{state.error}</FormNotice>}
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><TextField name="line1" label="Street address" autoComplete="address-line1" defaultValue={v?.line1} error={fe?.line1} /></div>
      <div className="sm:col-span-2"><TextField name="line2" label="Apartment, estate or landmark" optional autoComplete="address-line2" defaultValue={v?.line2} error={fe?.line2} /></div>
      <TextField name="city" label="City or town" autoComplete="address-level2" defaultValue={v?.city} error={fe?.city} />
      <TextField name="state" label="State or region" autoComplete="address-level1" list="account-states" defaultValue={v?.state} error={fe?.state} />
      <SelectField name="country" label="Country" options={COUNTRIES} defaultValue={v?.country ?? defaultCountry} error={fe?.country} />
      <TextField name="phone" label="Phone" optional type="tel" inputMode="tel" autoComplete="tel" defaultValue={v?.phone} error={fe?.phone} />
    </div>
    <datalist id="account-states">{NIGERIAN_STATES.map(s => <option key={s} value={s} />)}</datalist>
    <div className="flex flex-wrap gap-2">
      <button type="submit" disabled={pending} className={primary}>{pending ? 'Saving…' : 'Save address'}</button>
      <button type="button" onClick={onDone} className={outline}>Cancel</button>
    </div>
  </form>
}

export function AddressBook({ addresses }: { addresses: Address[] }) {
  const [adding, setAdding] = useState(false)
  const close = () => setAdding(false)
  return <div className="grid gap-4">
    {addresses.length === 0 && !adding && <p className="rounded-2xl bg-panel px-5 py-6 text-sm text-muted" style={plain}>No saved addresses yet. Save one now and checkout will fill it in for you.</p>}
    {addresses.length > 0 && <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">{addresses.map((a, i) => <AddressRow key={`${a.line1}-${a.city}-${i}`} address={a} index={i} />)}</ul>}
    {adding ? <AddAddressForm onDone={close} /> : <div><button type="button" onClick={() => setAdding(true)} className={outline}>Add an address</button></div>}
  </div>
}

/* ---------- security ---------- */

export function PasswordReset({ provider, email }: { provider: 'password' | 'google'; email: string }) {
  const [state, action, pending] = useActionState(sendResetLinkAction, null)
  if (provider === 'google') return <p className="text-sm text-muted" style={plain}>You sign in with Google, so your password is managed in your Google account.</p>
  return <form action={action} className="grid gap-3 sm:max-w-md">
    <p className="text-sm text-muted" style={plain}>To change your password we will email a secure reset link to {email}.</p>
    {state?.error && <FormNotice kind="error">{state.error}</FormNotice>}
    {state?.ok && state.message && <FormNotice kind="success">{state.message}</FormNotice>}
    <div><button type="submit" disabled={pending} className={outline}>{pending ? 'Sending…' : 'Email me a reset link'}</button></div>
  </form>
}
