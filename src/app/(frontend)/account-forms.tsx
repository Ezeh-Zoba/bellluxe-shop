'use client'

// Interactive parts of /account: profile name, address book (add / edit / make default / remove), password reset link.
// Each form posts to a server action in _actions/account.ts, shows inline errors, and refreshes the page on success.
import { useRouter } from 'next/navigation'
import { useActionState, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { FormNotice, SelectField, TextField, useFocusFirstInvalid } from '@/components/form-fields'
import { COUNTRIES, NIGERIAN_STATES } from '@/components/geo'
import { SubmitButton } from '@/components/spinner'
import { useToast } from '@/components/toast'
import { outline, plain, primary } from '@/components/ui'
import type { Address } from '@/lib/types'
import type { FormState } from './_lib/form-state'
import { addAddressAction, defaultAddressAction, removeAddressAction, saveProfileAction, sendResetLinkAction, updateAddressAction } from './_actions/account'

/** One toast per result of a useActionState form: a fixed `success` text when it worked, the action's own (already friendly)
 *  error otherwise. Field errors stay inline only. */
function useResultToast(state: FormState, success: string) {
  const toast = useToast()
  const seen = useRef<FormState>(null)
  useEffect(() => {
    if (!state || state === seen.current) return
    seen.current = state
    if (state.ok) toast.success(success)
    else if (state.error) toast.error(state.error)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new `state` should toast.
  }, [state])
}

/* ---------- profile ---------- */

export function ProfileForm({ name, email, provider, since }: { name: string; email: string; provider: 'password' | 'google'; since: string }) {
  const router = useRouter()
  const [state, action, pending] = useActionState(saveProfileAction, null)
  const form = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(form, state?.fieldErrors)
  useResultToast(state, 'Profile saved.')
  useEffect(() => { if (state?.ok) router.refresh() }, [state, router])
  return <form ref={form} action={action} noValidate className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
    {state?.error && <div className="sm:col-span-2"><FormNotice kind="error">{state.error}</FormNotice></div>}
    {state?.ok && state.message && <div className="sm:col-span-2"><FormNotice kind="success">{state.message}</FormNotice></div>}
    <TextField name="name" label="Full name" autoComplete="name" defaultValue={state?.values?.name ?? name} error={state?.fieldErrors?.name} />
    <TextField name="email" label="Email" type="email" value={email} readOnly hint="Your email is your sign-in, so it cannot be changed here." />
    <p className="text-sm text-muted sm:col-span-2" style={plain}>Signed in with {provider === 'google' ? 'Google' : 'email and password'}{since ? ` · Member since ${since}` : ''}</p>
    <div className="sm:col-span-2"><SubmitButton pending={pending} pendingLabel="Saving…" className={`${primary} w-full sm:w-auto`}>Save changes</SubmitButton></div>
  </form>
}

/* ---------- addresses ---------- */

type AddressAction = (prev: FormState, formData: FormData) => Promise<FormState>

/** Shared by "New address" and "Edit": same fields, same inline errors. `hidden` carries the position guard when editing. */
function AddressForm({ action: act, title, submitLabel, successText, initial, hidden, onDone, defaultCountry = 'Nigeria' }: { action: AddressAction; title: string; submitLabel: string; successText: string; initial?: Address; hidden?: ReactNode; onDone: () => void; defaultCountry?: string }) {
  const router = useRouter()
  const [state, action, pending] = useActionState(act, null)
  const form = useRef<HTMLFormElement>(null)
  const listId = useId()
  useFocusFirstInvalid(form, state?.fieldErrors)
  useResultToast(state, successText)
  useEffect(() => { if (state?.ok) { router.refresh(); onDone() } }, [state, router, onDone])
  const v = state?.values
  const fe = state?.fieldErrors
  return <form ref={form} action={action} noValidate className="grid gap-4 rounded-3xl border border-line bg-paper p-4 sm:p-6">
    <h3 className="font-editorial text-xl">{title}</h3>
    {hidden}
    {state?.error && <FormNotice kind="error">{state.error}</FormNotice>}
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><TextField name="line1" label="Street address" autoComplete="address-line1" defaultValue={v?.line1 ?? initial?.line1} error={fe?.line1} /></div>
      <div className="sm:col-span-2"><TextField name="line2" label="Apartment, estate or landmark" optional autoComplete="address-line2" defaultValue={v?.line2 ?? initial?.line2} error={fe?.line2} /></div>
      <TextField name="city" label="City or town" autoComplete="address-level2" defaultValue={v?.city ?? initial?.city} error={fe?.city} />
      <TextField name="state" label="State or region" autoComplete="address-level1" list={listId} defaultValue={v?.state ?? initial?.state} error={fe?.state} />
      <SelectField name="country" label="Country" options={COUNTRIES} defaultValue={v?.country ?? initial?.country ?? defaultCountry} error={fe?.country} />
      <TextField name="phone" label="Phone" optional type="tel" inputMode="tel" autoComplete="tel" defaultValue={v?.phone ?? initial?.phone} error={fe?.phone} />
    </div>
    <datalist id={listId}>{NIGERIAN_STATES.map(s => <option key={s} value={s} />)}</datalist>
    <div className="grid gap-2 sm:flex sm:flex-wrap">
      <SubmitButton pending={pending} pendingLabel="Saving…" className={primary}>{submitLabel}</SubmitButton>
      <button type="button" onClick={onDone} className={outline}>Cancel</button>
    </div>
  </form>
}

const dangerButton = 'font-display inline-flex min-h-12 items-center justify-center rounded-full border border-danger/50 px-5 text-sm uppercase text-danger transition-colors hover:bg-danger/10 disabled:opacity-60'

function AddressRow({ address, index }: { address: Address; index: number }) {
  const router = useRouter()
  const [removeState, remove, removing] = useActionState(removeAddressAction, null)
  const [defaultState, makeDefault, settingDefault] = useActionState(defaultAddressAction, null)
  const [confirming, setConfirming] = useState(false)
  const [editing, setEditing] = useState(false)
  const stopEditing = useCallback(() => setEditing(false), [])
  useResultToast(removeState, 'Address removed.')
  useResultToast(defaultState, 'Default address updated.')
  useEffect(() => { if (removeState?.ok || defaultState?.ok) router.refresh() }, [removeState, defaultState, router])
  const hidden = <><input type="hidden" name="index" value={index} /><input type="hidden" name="line1" value={address.line1} /></>
  const error = removeState?.error ?? defaultState?.error
  if (editing) return <li className="min-w-0 md:col-span-2"><AddressForm action={updateAddressAction} title={index === 0 ? 'Edit default address' : 'Edit address'} submitLabel="Save changes" successText="Address updated." initial={address} onDone={stopEditing} hidden={<><input type="hidden" name="index" value={index} /><input type="hidden" name="originalLine1" value={address.line1} /></>} /></li>
  return <li className={`min-w-0 rounded-3xl border bg-paper p-4 sm:p-5 ${index === 0 ? 'border-ink' : 'border-line'}`}>
    <div className="flex flex-wrap items-center gap-2">
      <p className="font-display text-sm uppercase">{index === 0 ? 'Default address' : `Address ${index + 1}`}</p>
      {index === 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] tracking-wider text-on-brand">Default</span>}
    </div>
    <p className="mt-2 break-words text-sm leading-relaxed" style={plain}>
      {address.line1}{address.line2 ? `, ${address.line2}` : ''}<br />
      {address.city}, {address.state}<br />
      {address.country}
      {address.phone && <><br /><span className="text-muted">{address.phone}</span></>}
    </p>
    {error && <div className="mt-3"><FormNotice kind="error">{error}</FormNotice></div>}
    {confirming
      ? <form action={remove} className="mt-4 grid gap-3 rounded-2xl bg-panel p-4">{hidden}<p className="text-sm" style={plain}>Remove this address? This cannot be undone.</p><div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setConfirming(false)} className={outline}>Keep it</button><SubmitButton pending={removing} pendingLabel="Removing…" className={dangerButton}>Yes, remove</SubmitButton></div></form>
      : <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setEditing(true)} className={`${outline} flex-1 sm:flex-none`}>Edit</button>
        {index > 0 && <form action={makeDefault} className="flex-1 sm:flex-none">{hidden}<SubmitButton pending={settingDefault} pendingLabel="Updating…" className={`${outline} w-full`}>Make default</SubmitButton></form>}
        <button type="button" onClick={() => setConfirming(true)} className={`${dangerButton} flex-1 sm:flex-none`}>Remove</button>
      </div>}
  </li>
}

export function AddressBook({ addresses }: { addresses: Address[] }) {
  const [adding, setAdding] = useState(false)
  const close = useCallback(() => setAdding(false), [])
  return <div className="grid gap-4">
    {addresses.length === 0 && !adding && <p className="rounded-2xl bg-panel px-5 py-6 text-sm text-muted" style={plain}>No saved addresses yet. Save one now and checkout will fill it in for you.</p>}
    {addresses.length > 0 && <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">{addresses.map((a, i) => <AddressRow key={`${a.line1}-${a.city}-${i}`} address={a} index={i} />)}</ul>}
    {adding ? <AddressForm action={addAddressAction} title="New address" submitLabel="Save address" successText="Address saved." onDone={close} /> : <div><button type="button" onClick={() => setAdding(true)} className={`${outline} w-full sm:w-auto`}>Add an address</button></div>}
  </div>
}

/* ---------- security ---------- */

export function PasswordReset({ provider, email }: { provider: 'password' | 'google'; email: string }) {
  const [state, action, pending] = useActionState(sendResetLinkAction, null)
  useResultToast(state, 'Reset link sent. Check your email.')
  if (provider === 'google') return <p className="text-sm text-muted" style={plain}>You sign in with Google, so your password is managed in your Google account.</p>
  return <form action={action} className="grid gap-3 sm:max-w-md">
    <p className="text-sm text-muted" style={plain}>To change your password we will email a secure reset link to {email}.</p>
    {state?.error && <FormNotice kind="error">{state.error}</FormNotice>}
    {state?.ok && state.message && <FormNotice kind="success">{state.message}</FormNotice>}
    <div><SubmitButton pending={pending} pendingLabel="Sending…" className={outline}>Email me a reset link</SubmitButton></div>
  </form>
}


