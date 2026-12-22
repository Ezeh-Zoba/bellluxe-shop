'use client'

// Store settings: the few numbers and addresses the checkout, discounts and emails actually use,
// plus a read-only view of which services are still running on mock adapters.
import { useState, type ReactNode } from 'react'
import type { StoreSettings } from '@/lib/types'
import { money, type SettingsInput } from '../../_lib/shared'
import { saveSettingsAction } from './actions'
import { Badge, btn, Field, fieldClass, Notice, nm, PageHead, useAction } from './ui'

const SERVICES: { key: string; name: string; live: string; env: string }[] = [
  { key: 'data', name: 'Database', live: 'Firestore stores products, orders, customers and subscribers.', env: 'DATA_MODE' },
  { key: 'auth', name: 'Sign-in', live: 'Firebase Auth handles Google and email sign-in.', env: 'AUTH_MODE' },
  { key: 'payments', name: 'Payments', live: 'Paystack takes card payments and confirms them by webhook.', env: 'PAYMENTS_MODE' },
  { key: 'mail', name: 'Emails', live: 'Mailtrap sends order, welcome and newsletter emails.', env: 'MAIL_MODE' },
]

function Section({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return <section className="rounded-3xl border border-line bg-paper p-5 sm:p-7"><h2 className="font-editorial text-2xl">{title}</h2>{desc && <p className="mt-1 text-sm text-muted" style={nm}>{desc}</p>}<div className="mt-5 grid gap-5">{children}</div></section>
}
function Naira({ label, hint, error, value, onChange }: { label: string; hint?: string; error?: string; value: string; onChange: (v: string) => void }) {
  return <Field label={label} hint={hint} error={error}><span className="relative"><span aria-hidden="true" className="absolute top-1/2 left-3 -translate-y-1/2 text-muted">₦</span>
    <input inputMode="numeric" className={`${fieldClass} pl-7`} value={value} aria-invalid={error ? true : undefined} onChange={e => onChange(e.target.value)} /></span></Field>
}

const toForm = (s: StoreSettings): SettingsInput => ({
  shippingLagos: String(s.shippingLagos), shippingNigeria: String(s.shippingNigeria), internationalNote: s.internationalNote, freeShippingThreshold: String(s.freeShippingThreshold),
  newsletterDiscountPercent: String(s.newsletterDiscountPercent), referralReward: String(s.referralReward), supportEmail: s.supportEmail,
})

export default function Settings({ settings, services }: { settings: StoreSettings; services: Record<string, 'mock' | 'live'> }) {
  const { run, pending } = useAction()
  const saved = toForm(settings)
  const [f, setF] = useState<SettingsInput>(saved)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [summary, setSummary] = useState('')
  const dirty = (Object.keys(saved) as (keyof SettingsInput)[]).some(k => f[k].trim() !== saved[k])
  const up = (patch: Partial<SettingsInput>) => setF(x => ({ ...x, ...patch }))
  const threshold = Number(f.freeShippingThreshold.replace(/[,\s]/g, ''))
  const reward = Number(f.referralReward.replace(/[,\s]/g, ''))

  async function save() {
    setErrors({}); setSummary('')
    const r = await run(() => saveSettingsAction(f), 'Settings saved')
    if (r?.ok) { // show the values the way the server stored them (numbers without commas, email in lower case)
      const num = (v: string) => v.trim().replace(/[,\s₦]/g, '')
      setF(x => ({ shippingLagos: num(x.shippingLagos), shippingNigeria: num(x.shippingNigeria), internationalNote: x.internationalNote.trim(), freeShippingThreshold: num(x.freeShippingThreshold), newsletterDiscountPercent: num(x.newsletterDiscountPercent), referralReward: num(x.referralReward), supportEmail: x.supportEmail.trim().toLowerCase() }))
    } else if (r && !r.ok) { setErrors(r.fieldErrors ?? {}); setSummary(r.error ?? '') }
  }

  return <div className="pb-24">
    <PageHead title="Settings" sub="Shipping, offers and the contact address. Changes apply to the whole store as soon as you save." />
    <div className="grid max-w-3xl gap-5">
      {summary && <Notice tone="error">{summary}</Notice>}
      <Section title="Shipping">
        <div className="grid gap-4 sm:grid-cols-2">
          <Naira label="Shipping within Lagos" hint="Charged on orders delivered inside Lagos state." error={errors.shippingLagos} value={f.shippingLagos} onChange={v => up({ shippingLagos: v })} />
          <Naira label="Shipping to other Nigerian states" hint="Charged on every other Nigerian address, including Abuja (FCT)." error={errors.shippingNigeria} value={f.shippingNigeria} onChange={v => up({ shippingNigeria: v })} />
          <Naira label="Free shipping from" hint={Number.isFinite(threshold) && f.freeShippingThreshold.trim() ? `Orders of ${money(threshold)} or more ship free within Nigeria. Use 0 for no free-shipping offer.` : 'Orders at or above this subtotal ship free within Nigeria. Use 0 for none.'} error={errors.freeShippingThreshold} value={f.freeShippingThreshold} onChange={v => up({ freeShippingThreshold: v })} />
        </div>
        <Field label="International delivery note" hint="Shown to customers who choose an address outside Nigeria. International orders are not sold at checkout; they are quoted by email to the support email below." error={errors.internationalNote}>
          <textarea rows={3} maxLength={400} className={fieldClass} value={f.internationalNote} aria-invalid={errors.internationalNote ? true : undefined} onChange={e => up({ internationalNote: e.target.value })} /></Field>
      </Section>
      <Section title="Offers">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Newsletter discount (%)" hint="Given to a new subscriber for their first order. 5 means 5% off." error={errors.newsletterDiscountPercent}>
            <input inputMode="numeric" className={fieldClass} value={f.newsletterDiscountPercent} aria-invalid={errors.newsletterDiscountPercent ? true : undefined} onChange={e => up({ newsletterDiscountPercent: e.target.value })} /></Field>
          <Naira label="Referral reward" hint={Number.isFinite(reward) && f.referralReward.trim() ? `${money(reward)} credit for the friend and for the person who invited them, after the friend’s first paid order.` : 'Credit for both people after the friend’s first paid order.'} error={errors.referralReward} value={f.referralReward} onChange={v => up({ referralReward: v })} />
        </div>
      </Section>
      <Section title="Contact">
        <Field label="Support email" hint="Shown to customers and used for store notifications." error={errors.supportEmail}><input type="email" className={fieldClass} value={f.supportEmail} aria-invalid={errors.supportEmail ? true : undefined} onChange={e => up({ supportEmail: e.target.value })} /></Field>
      </Section>

      <Section title="Connected services" desc="Each service runs on a built-in mock until you connect the real account.">
        <ul className="divide-y divide-line rounded-2xl border border-line">{SERVICES.map(s => { const mode = services[s.key] === 'live' ? 'Live' : 'Mock'; return <li key={s.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1"><p className="font-semibold" style={nm}>{s.name}</p><p className="text-sm text-muted" style={nm}>{mode === 'Live' ? s.live : `Built-in mock. Set ${s.env}=live once the account is connected.`}</p></div><Badge>{mode}</Badge></li> })}</ul>
        <p className="text-sm text-muted" style={nm}>Going live means adding the credentials to the deployment environment and switching the variable. The admin and the store need no code changes.</p>
      </Section>
    </div>

    {dirty && <div role="region" aria-label="Unsaved changes" className="fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-xl items-center gap-3 rounded-full bg-ink py-2 pr-2 pl-6 text-paper shadow-2xl" style={{ animation: 'menu-in .2s ease-out' }}>
      <span className="flex-1 text-sm" style={nm}>You have unsaved changes</span>
      <button type="button" className="min-h-11 rounded-full px-4 text-sm hover:bg-paper/15" onClick={() => { setF(saved); setErrors({}); setSummary('') }}>Discard</button>
      <button type="button" className="min-h-11 rounded-full bg-paper px-5 text-sm text-ink hover:opacity-90 disabled:opacity-60" disabled={pending} onClick={save}>{pending ? 'Saving…' : 'Save changes'}</button></div>}
  </div>
}
