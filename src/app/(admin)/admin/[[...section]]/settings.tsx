'use client'

// Store settings: the few numbers and addresses the checkout, discounts and emails actually use,
// plus a read-only view of which services are still running on mock adapters.
import { useState, type ReactNode } from 'react'
import { DAY_NAMES, formatPickupHours, WEEK_ORDER } from '@/lib/pickup'
import type { StoreSettings } from '@/lib/types'
import { money, type SettingsInput } from '../../_lib/shared'
import { SubmitButton } from '@/components/spinner'
import { saveSettingsAction } from './actions'
import { Field, fieldClass, type GlyphName, Notice, nm, PageHead, SectionCard, StateChip, SummaryStrip, Switch, useAction, useToast } from './ui'

const SERVICES: { key: string; name: string; live: string; mock: string; env: string }[] = [
  { key: 'data', name: 'Database', live: 'Products, orders, customers and subscribers are stored safely online.', mock: 'Using built-in sample data. Nothing is stored in a real database yet.', env: 'DATA_MODE' },
  { key: 'auth', name: 'Sign-in', live: 'Customers can sign in with Google or an email and password.', mock: 'Customers sign in with test accounts. Real Google sign-in is not connected yet.', env: 'AUTH_MODE' },
  { key: 'payments', name: 'Payments', live: 'Card payments go through Paystack and orders are marked paid automatically.', mock: 'Checkout uses a practice payment page. No real money moves.', env: 'PAYMENTS_MODE' },
  { key: 'mail', name: 'Emails', live: 'Order, welcome and newsletter emails are delivered to customers.', mock: 'Emails are saved to a test outbox instead of being sent to real inboxes.', env: 'MAIL_MODE' },
]

/** 1500000 -> "1,500,000". Keeps a trailing dot or decimals while typing. */
const group = (raw: string) => { const [i, d] = raw.split('.'); return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${d === undefined ? '' : `.${d}`}` }
const digits = (v: string) => v.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')

function Section({ title, desc, icon, status, children }: { title: string; desc?: string; icon: GlyphName; status?: ReactNode; children: ReactNode }) {
  return <SectionCard icon={icon} title={title} desc={desc} status={status}>{children}</SectionCard>
}
function Naira({ label, hint, error, value, onChange }: { label: string; hint?: string; error?: string; value: string; onChange: (v: string) => void }) {
  // The state holds plain digits (what the server expects); the box shows them with thousands separators.
  return <Field label={label} hint={hint} error={error}><span className="relative"><span aria-hidden="true" className="absolute top-1/2 left-3 -translate-y-1/2 text-muted">₦</span>
    <input inputMode="decimal" className={`${fieldClass} pl-7`} value={group(value)} aria-invalid={error ? true : undefined} onChange={e => onChange(digits(e.target.value))} /></span></Field>
}

const toForm = (s: StoreSettings): SettingsInput => ({
  shippingLagos: String(s.shippingLagos), shippingNigeria: String(s.shippingNigeria), internationalNote: s.internationalNote, freeShippingThreshold: String(s.freeShippingThreshold),
  newsletterDiscountPercent: String(s.newsletterDiscountPercent), referralReward: String(s.referralReward), supportEmail: s.supportEmail,
  instagramUrl: s.instagramUrl ?? '', homeVideoUrl: s.homeVideoUrl ?? '',
  pickupEnabled: String(s.pickupEnabled), pickupAddress: s.pickupAddress,
  pickupDays: (s.pickupSchedule?.days ?? []).join(','), pickupOpens: s.pickupSchedule?.opens ?? '', pickupCloses: s.pickupSchedule?.closes ?? '',
  ordersPaused: String(s.ordersPaused === true),
})

export default function Settings({ settings, services }: { settings: StoreSettings; services: Record<string, 'mock' | 'live'> }) {
  const { run, pending } = useAction()
  const toast = useToast()
  const saved = toForm(settings)
  const [f, setF] = useState<SettingsInput>(saved)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [summary, setSummary] = useState('')
  const dirty = (Object.keys(saved) as (keyof SettingsInput)[]).some(k => f[k].trim() !== saved[k])
  const up = (patch: Partial<SettingsInput>) => setF(x => ({ ...x, ...patch }))
  const days = f.pickupDays.split(',').filter(Boolean).map(Number)
  const hoursPreview = formatPickupHours({ days, opens: f.pickupOpens, closes: f.pickupCloses })
  const threshold = Number(f.freeShippingThreshold.replace(/[,\s]/g, ''))
  const reward = Number(f.referralReward.replace(/[,\s]/g, ''))
  const connected = SERVICES.filter(s => services[s.key] === 'live').length

  async function save() {
    setErrors({}); setSummary('')
    const r = await run(() => saveSettingsAction(f), 'Settings saved')
    if (r?.ok) { // show the values the way the server stored them (numbers without commas, email in lower case)
      const num = (v: string) => v.trim().replace(/[,\s₦]/g, '')
      setF(x => ({ shippingLagos: num(x.shippingLagos), shippingNigeria: num(x.shippingNigeria), internationalNote: x.internationalNote.trim(), freeShippingThreshold: num(x.freeShippingThreshold), newsletterDiscountPercent: num(x.newsletterDiscountPercent), referralReward: num(x.referralReward), supportEmail: x.supportEmail.trim().toLowerCase(), instagramUrl: x.instagramUrl.trim(), homeVideoUrl: x.homeVideoUrl.trim(), pickupEnabled: x.pickupEnabled, pickupAddress: x.pickupAddress.trim(), pickupDays: x.pickupDays, pickupOpens: x.pickupOpens, pickupCloses: x.pickupCloses, ordersPaused: x.ordersPaused }))
    } else if (r && !r.ok) {
      setErrors(r.fieldErrors ?? {}); setSummary(r.error ?? 'Some fields need fixing. They are marked below.')
      if (r.fieldErrors) toast(r.error ?? 'Some fields need fixing. They are marked below.', 'error') // useAction only toasts errors that have no field errors
    }
  }

  return <div>
    <PageHead title="Settings" sub="Shipping, offers and the contact address. Changes apply to the whole store as soon as you save." />
    <div className="grid max-w-3xl gap-5">
      <SummaryStrip items={[
        { label: 'Online orders', value: saved.ordersPaused === 'true' ? 'Paused' : 'Open', tone: saved.ordersPaused === 'true' ? 'warn' : 'on' },
        { label: 'Store pickup', value: saved.pickupEnabled === 'true' ? 'On' : 'Off', tone: saved.pickupEnabled === 'true' ? 'on' : 'off' },
        { label: 'Free shipping from', value: Number(saved.freeShippingThreshold) > 0 ? money(Number(saved.freeShippingThreshold)) : 'Not offered' },
        { label: 'Services live', value: `${connected} of ${SERVICES.length}`, tone: connected === SERVICES.length ? 'on' : 'warn' },
      ]} />
      {summary && <Notice tone="error">{summary}</Notice>}
      <Section title="Online orders" icon="lock" status={<StateChip tone={f.ordersPaused === 'true' ? 'warn' : 'on'}>{f.ordersPaused === 'true' ? 'Paused' : 'Open'}</StateChip>} desc="Use this while payments are not live yet, so visitors cannot mistake the sample prices for real ones.">
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">Pause online orders and hide prices<Switch on={f.ordersPaused === 'true'} onChange={v => up({ ordersPaused: String(v) })} label="Pause online orders and hide prices" /></label>
        <p className="text-sm text-muted" style={nm}>{f.ordersPaused === 'true' ? "Shoppers see “Price soon” instead of prices, cannot add pieces to the bag and cannot check out. Your saved prices are not changed." : "Orders are open: shoppers see prices and can check out."}</p>
      </Section>
      <Section title="Shipping" icon="truck">
        <div className="grid gap-4 sm:grid-cols-2">
          <Naira label="Shipping within Lagos" hint="Charged on orders delivered inside Lagos state." error={errors.shippingLagos} value={f.shippingLagos} onChange={v => up({ shippingLagos: v })} />
          <Naira label="Shipping to other Nigerian states" hint="Charged on every other Nigerian address, including Abuja (FCT)." error={errors.shippingNigeria} value={f.shippingNigeria} onChange={v => up({ shippingNigeria: v })} />
          <Naira label="Free shipping from" hint={Number.isFinite(threshold) && f.freeShippingThreshold.trim() ? `Orders of ${money(threshold)} or more ship free within Nigeria. Use 0 for no free-shipping offer.` : 'Orders at or above this subtotal ship free within Nigeria. Use 0 for none.'} error={errors.freeShippingThreshold} value={f.freeShippingThreshold} onChange={v => up({ freeShippingThreshold: v })} />
        </div>
        <Field label="International delivery note" hint="Shown to customers who choose an address outside Nigeria. International orders are not sold at checkout; they are quoted by email to the support email below." error={errors.internationalNote}>
          <textarea rows={3} maxLength={400} className={fieldClass} value={f.internationalNote} aria-invalid={errors.internationalNote ? true : undefined} onChange={e => up({ internationalNote: e.target.value })} /></Field>
      </Section>
      <Section title="Store pickup" icon="store" status={<StateChip tone={f.pickupEnabled === 'true' ? 'on' : 'off'}>{f.pickupEnabled === 'true' ? 'On' : 'Off'}</StateChip>} desc="Customers can choose to collect their order from the store instead of paying for delivery. Pickup is always free.">
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">Offer store pickup at checkout<Switch on={f.pickupEnabled === 'true'} onChange={v => up({ pickupEnabled: String(v) })} label="Offer store pickup at checkout" /></label>
        <Field label="Pickup address" hint="Shown at checkout and in the order emails. If you leave it empty, customers are told you will confirm the address by email." error={errors.pickupAddress}>
          <textarea rows={2} maxLength={200} className={fieldClass} value={f.pickupAddress} aria-invalid={errors.pickupAddress ? true : undefined} onChange={e => up({ pickupAddress: e.target.value })} /></Field>
        <fieldset className="grid gap-3">
          <legend className="text-sm font-semibold">Opening hours <span className="font-normal text-muted" style={nm}>(optional)</span></legend>
          <div role="group" aria-label="Open days" className="flex flex-wrap gap-2">{WEEK_ORDER.map(d => {
            const on = days.includes(d)
            return <button key={d} type="button" aria-pressed={on} aria-label={DAY_NAMES[d]} onClick={() => up({ pickupDays: (on ? days.filter(x => x !== d) : [...days, d]).join(',') })}
              className={`min-h-11 min-w-12 rounded-full border px-3 text-sm transition-colors ${on ? 'border-ink bg-brand text-on-brand' : 'border-line hover:bg-panel'}`} style={nm}>{DAY_NAMES[d].slice(0, 3)}</button>
          })}</div>
          {errors.pickupDays && <p role="alert" className="text-sm text-danger" style={nm}>{errors.pickupDays}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Opens" error={errors.pickupOpens}><input type="time" step={900} className={fieldClass} value={f.pickupOpens} aria-invalid={errors.pickupOpens ? true : undefined} onChange={e => up({ pickupOpens: e.target.value })} /></Field>
            <Field label="Closes" error={errors.pickupCloses}><input type="time" step={900} className={fieldClass} value={f.pickupCloses} aria-invalid={errors.pickupCloses ? true : undefined} onChange={e => up({ pickupCloses: e.target.value })} /></Field>
          </div>
          <p className="text-sm text-muted" style={nm}>{hoursPreview ? <>Customers will see: <strong className="text-ink">{hoursPreview}</strong></> : 'No opening hours will be shown. Pick the days and both times to add them.'}
            {(days.length > 0 || f.pickupOpens || f.pickupCloses) && <> <button type="button" className="underline underline-offset-4" onClick={() => up({ pickupDays: '', pickupOpens: '', pickupCloses: '' })}>Clear hours</button></>}</p>
        </fieldset>
      </Section>
      <Section title="Offers" icon="tag">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Newsletter discount (%)" hint="Given to a new subscriber for their first order. 5 means 5% off." error={errors.newsletterDiscountPercent}>
            <input inputMode="numeric" className={fieldClass} value={f.newsletterDiscountPercent} aria-invalid={errors.newsletterDiscountPercent ? true : undefined} onChange={e => up({ newsletterDiscountPercent: digits(e.target.value) })} /></Field>
          <Naira label="Referral reward" hint={Number.isFinite(reward) && f.referralReward.trim() ? `${money(reward)} credit for the friend and for the person who invited them, after the friend’s first paid order.` : 'Credit for both people after the friend’s first paid order.'} error={errors.referralReward} value={f.referralReward} onChange={v => up({ referralReward: v })} />
        </div>
      </Section>
      <Section title="Contact" icon="mail">
        <Field label="Support email" hint="Shown to customers and used for store notifications." error={errors.supportEmail}><input type="email" className={fieldClass} value={f.supportEmail} aria-invalid={errors.supportEmail ? true : undefined} onChange={e => up({ supportEmail: e.target.value })} /></Field>
      </Section>
      <Section title="Social and video" icon="share">
        <Field label="Instagram link" hint="The “In the field” photos and the footer Instagram icon open this page." error={errors.instagramUrl}><input type="url" inputMode="url" placeholder="https://www.instagram.com/__belluxe" className={fieldClass} value={f.instagramUrl} aria-invalid={errors.instagramUrl ? true : undefined} onChange={e => up({ instagramUrl: e.target.value })} /></Field>
        <Field label="Home page video" hint="Paste a YouTube, Vimeo or Instagram reel link, or a direct .mp4 link. It appears under “In the field”. Leave empty to show the Belluxe film that comes with the site." error={errors.homeVideoUrl}><input type="url" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" className={fieldClass} value={f.homeVideoUrl} aria-invalid={errors.homeVideoUrl ? true : undefined} onChange={e => up({ homeVideoUrl: e.target.value })} /></Field>
      </Section>

      {/* Saving the form: always visible, sticks to the bottom of the screen while the form is longer than the window. */}
      <div role="region" aria-label="Save settings" className="sticky bottom-3 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-3xl border border-line bg-paper/95 p-2 pl-5 shadow-xl backdrop-blur max-sm:-mx-1">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-sm" style={nm} aria-live="polite">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: dirty ? '#b7791f' : '#2f855a' }} />
          <span className={dirty ? 'font-semibold' : 'text-muted'}>{dirty ? 'Unsaved changes' : 'All changes saved'}</span></p>
        {dirty && <button type="button" className="min-h-11 rounded-full px-4 text-sm text-muted hover:bg-panel hover:text-ink" disabled={pending} onClick={() => { setF(saved); setErrors({}); setSummary('') }}>Discard</button>}
        <SubmitButton type="button" className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-6 text-sm text-on-brand transition-opacity hover:opacity-85 disabled:opacity-40" pending={pending} pendingLabel="Saving…" disabled={!dirty} onClick={save}>Save changes</SubmitButton>
      </div>

      <Section title="Connected services" icon="plug" status={<StateChip tone={connected === SERVICES.length ? 'on' : 'warn'}>{connected} of {SERVICES.length} live</StateChip>} desc={connected === SERVICES.length ? 'Everything is connected to a real account.' : `${connected} of ${SERVICES.length} connected. The rest run in demo mode with practice data, so you can try the store safely.`}>
        <ul className="divide-y divide-line rounded-2xl border border-line">{SERVICES.map(s => { const live = services[s.key] === 'live'; return <li key={s.key} className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-3"><p className="font-semibold" style={nm}>{s.name}</p><StatusPill live={live} /></div>
          <p className="mt-1 text-sm text-muted" style={nm}>{live ? s.live : s.mock}</p></li> })}</ul>
        <details className="group rounded-2xl border border-line text-sm" style={nm}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 text-muted hover:text-ink [&::-webkit-details-marker]:hidden">Developer details<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180"><path d="m6 9 6 6 6-6" /></svg></summary>
          <div className="grid gap-3 border-t border-line px-4 py-4 text-muted">
            <p>Going live means adding each service’s credentials to the deployment environment and switching its variable to <code>live</code>. The admin and the store need no code changes.</p>
            <ul className="grid gap-1.5">{SERVICES.map(s => <li key={s.key} className="flex flex-wrap items-center justify-between gap-x-3"><span>{s.name}</span><code className="text-ink">{s.env}={services[s.key] === 'live' ? 'live' : 'mock'}</code></li>)}</ul>
          </div>
        </details>
      </Section>
    </div>
  </div>
}

/** Connected is green; demo mode is a calm neutral, because running on practice data is a normal state, not a fault. */
function StatusPill({ live }: { live: boolean }) {
  return live
    ? <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap" style={{ ...nm, color: '#2f855a', background: 'color-mix(in srgb, #2f855a 14%, transparent)' }}><span aria-hidden="true" className="size-1.5 rounded-full bg-[#2f855a]" />Connected</span>
    : <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-panel px-2.5 py-1 text-xs font-medium whitespace-nowrap text-muted" style={nm}><span aria-hidden="true" className="size-1.5 rounded-full bg-muted/60" />Demo mode</span>
}
