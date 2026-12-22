'use client'

// Checkout: contact + delivery address + discount code -> POST /api/checkout -> redirect to the payment page.
// Prices are NEVER sent. The bag only contributes (slug, colour, size, qty); the server re-prices everything,
// and previewQuoteAction asks the same pricing code for the totals shown here (discount code, shipping, total).
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useBag } from '@/components/bag-context'
import { FormNotice, SelectField, TextField } from '@/components/form-fields'
import { INTERNATIONAL_COUNTRY_OPTION, NIGERIAN_STATES, canonicalState, isNigeria, shippingFor, shippingZone } from '@/lib/shipping'
import { money } from '@/components/money'
import { isLowStock, maxQty } from '@/components/stock'
import { inputClass, kicker, outline, pageWidth, plain, primary } from '@/components/ui'
import type { Address, StoreSettings } from '@/lib/types'
import { previewQuoteAction, type QuotePreview } from './_actions/checkout'
import { PaymentBanner } from './payment-banner'

type Form = { email: string; name: string; line1: string; line2: string; city: string; state: string; country: string; phone: string }
type Prefill = { email?: string; name?: string; address?: Partial<Address> }
type Totals = { subtotal: number; shipping: number; discount: number; creditUsed: number; total: number }

const FIELDS: (keyof Form)[] = ['email', 'name', 'line1', 'line2', 'city', 'state', 'country', 'phone']
const FIELD_ALIASES: Record<string, string> = {
  'address.line1': 'line1', 'address.line2': 'line2', 'address.city': 'city', 'address.state': 'state', 'address.country': 'country', 'address.phone': 'phone',
  address: 'line1', code: 'discountCode', discount: 'discountCode',
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Server field errors may use several key styles ("address.city", "city"); fold them onto our input names. */
function normalizeErrors(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value) out[FIELD_ALIASES[key] ?? key.replace(/^address\./, '')] = value
  }
  return out
}

function validate(f: Form): Record<string, string> {
  const e: Record<string, string> = {}
  if (!EMAIL.test(f.email.trim())) e.email = 'Enter a valid email address.'
  if (f.name.trim().length < 2) e.name = 'Enter the recipient’s full name.'
  if (f.line1.trim().length < 3) e.line1 = 'Enter the street address.'
  if (f.city.trim().length < 2) e.city = 'Enter the city or town.'
  if (!canonicalState(f.state)) e.state = 'Choose your state.'
  if (!f.country.trim()) e.country = 'Choose a country.'
  else if (!isNigeria(f.country)) e.country = 'International orders are quoted by email.'
  if ((f.phone.match(/\d/g)?.length ?? 0) < 7) e.phone = 'Enter a phone number the courier can call.'
  return e
}

/** Only follow same-site paths or https (plus localhost for dev) when sending the customer to pay. */
function safeCheckoutUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  if (raw.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\')) return raw
  try {
    const u = new URL(raw)
    if (u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'))) return u.toString()
  } catch { /* not a URL */ }
  return null
}

export default function CheckoutFlow({ settings, prefill, saved, signedIn, suggestedCode, credit = 0 }: { settings: StoreSettings; prefill: Prefill; saved: Address[]; signedIn: boolean; suggestedCode?: string; credit?: number }) {
  const { ready, lines, subtotal } = useBag()
  const a = prefill.address
  const [form, setForm] = useState<Form>({
    email: prefill.email ?? '', name: prefill.name ?? '', line1: a?.line1 ?? '', line2: a?.line2 ?? '',
    city: a?.city ?? '', state: canonicalState(a?.state), country: isNigeria(a?.country) ? 'Nigeria' : INTERNATIONAL_COUNTRY_OPTION, phone: a?.phone ?? '',
  })
  // Outside Nigeria nothing is priced here: international delivery is quoted by email.
  const intl = !isNigeria(form.country)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [code, setCode] = useState('')
  const [appliedCode, setAppliedCode] = useState<string | undefined>()
  const [codeMsg, setCodeMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [applying, setApplying] = useState(false)
  const [quote, setQuote] = useState<Extract<QuotePreview, { ok: true }> | null>(null)
  const [quoteError, setQuoteError] = useState('')
  const [quoting, setQuoting] = useState(false)
  const offered = suggestedCode
  // Referral credit: signed-in customers can spend what they have earned. The server decides how much applies.
  const [useCredit, setUseCredit] = useState(false)

  const formRef = useRef<HTMLFormElement>(null)
  const emailRef = useRef(form.email)
  emailRef.current = form.email
  const seq = useRef(0)

  // What the server needs from the bag. Colour comes from the variant; prices are deliberately absent.
  const payload = useMemo(() => lines.map(l => ({ slug: l.slug, color: l.p.variants[l.variant]?.color || undefined, size: l.size || undefined, qty: l.qty })), [lines])
  const linesKey = JSON.stringify(payload)
  const payloadRef = useRef(payload)
  payloadRef.current = payload

  // Authoritative totals from the server pricing code whenever the bag or applied code changes.
  useEffect(() => {
    if (!ready || payloadRef.current.length === 0) return
    if (intl) { seq.current++; setQuoting(false); setQuoteError(''); return } // no price to preview; see the email-quote panel
    let alive = true
    const id = ++seq.current
    setQuoting(true)
    previewQuoteAction({ lines: payloadRef.current, discountCode: appliedCode, email: emailRef.current || undefined, useCredit: signedIn && useCredit, address: { country: form.country, state: form.state } })
      .then(res => {
        if (!alive || id !== seq.current) return
        setQuoting(false)
        if (res.ok) { setQuote(res); setQuoteError('') }
        else if (appliedCode) { setAppliedCode(undefined); setCodeMsg({ kind: 'error', text: res.error }) }
        else { setQuote(null); setQuoteError(res.error) }
      })
      .catch(() => {
        if (!alive || id !== seq.current) return
        setQuoting(false)
        setQuoteError('We could not confirm your total. Please refresh the page and try again.')
      })
    return () => { alive = false }
  }, [ready, linesKey, appliedCode, useCredit, signedIn, intl, form.country, form.state])

  // After a failed payment redirect the browser may restore this page from its back/forward cache.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) setSubmitting(false) }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  useEffect(() => { formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus() }, [errors])

  const set = (key: keyof Form) => (e: { target: { value: string } }) => {
    setForm(f => ({ ...f, [key]: e.target.value }))
    if (errors[key]) setErrors(({ [key]: _gone, ...rest }) => rest)
  }
  const bind = (key: keyof Form) => ({ name: key, value: form[key], onChange: set(key), error: errors[key] })

  const freeAt = settings.freeShippingThreshold
  const estimatedShipping = lines.length === 0 ? 0 : shippingFor(shippingZone(form), subtotal, settings) ?? 0
  const totals: Totals = quote ?? { subtotal, shipping: estimatedShipping, discount: 0, creditUsed: 0, total: subtotal + estimatedShipping }

  async function applyCode(raw: string) {
    const value = raw.trim()
    if (!value) { setCodeMsg({ kind: 'error', text: 'Enter a discount code.' }); return }
    if (!signedIn && !EMAIL.test(form.email.trim())) {
      setCodeMsg({ kind: 'error', text: 'Enter your email first. Discount codes are tied to your email address.' })
      formRef.current?.querySelector<HTMLInputElement>('input[name="email"]')?.focus()
      return
    }
    setApplying(true)
    setCodeMsg(null)
    const res = await previewQuoteAction({ lines: payloadRef.current, discountCode: value, email: form.email.trim() || undefined, useCredit: signedIn && useCredit, address: { country: form.country, state: form.state } })
    setApplying(false)
    if (!res.ok) { setCodeMsg({ kind: 'error', text: res.error }); return }
    if (res.discount <= 0) { setCodeMsg({ kind: 'error', text: 'That code does not reduce this order.' }); return }
    setQuote(res)
    setAppliedCode(res.discountCode ?? value)
    setCode('')
    setCodeMsg({ kind: 'ok', text: `Code applied. You save ${money(res.discount)}.` })
  }

  function removeCode() {
    setAppliedCode(undefined)
    setCode('')
    setCodeMsg(null)
  }

  function pickSaved(index: number) {
    const s = saved[index]
    if (!s) return
    const home = isNigeria(s.country)
    setForm(f => ({ ...f, line1: s.line1, line2: s.line2 ?? '', city: s.city, state: home ? canonicalState(s.state) : s.state, country: home ? 'Nigeria' : INTERNATIONAL_COUNTRY_OPTION, phone: s.phone ?? f.phone }))
    setErrors({})
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (submitting || !lines.length || intl) return
    const local = validate(form)
    if (Object.keys(local).length) { setErrors(local); setFormError('Please check the highlighted fields.'); return }
    setSubmitting(true)
    setFormError('')
    setErrors({})
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          lines: payloadRef.current,
          email: form.email.trim(),
          name: form.name.trim(),
          address: { line1: form.line1.trim(), ...(form.line2.trim() ? { line2: form.line2.trim() } : {}), city: form.city.trim(), state: form.state.trim(), country: form.country.trim(), phone: form.phone.trim() },
          discountCode: appliedCode ?? (code.trim() || undefined),
          ...(signedIn && useCredit ? { useCredit: true } : {}),
        }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; checkoutUrl?: unknown; error?: unknown; fieldErrors?: unknown } | null
      const url = data?.ok === true ? safeCheckoutUrl(data.checkoutUrl) : null
      if (url) { window.location.assign(url); return } // stay in the "submitting" state while the browser leaves
      const fieldErrors = normalizeErrors(data?.fieldErrors)
      if (fieldErrors.discountCode) setCodeMsg({ kind: 'error', text: fieldErrors.discountCode })
      setErrors(fieldErrors)
      setFormError(typeof data?.error === 'string' && data.error ? data.error : res.ok ? 'We could not start your payment. Please try again.' : 'Something went wrong on our side. Please try again in a moment.')
    } catch {
      setFormError('Network problem. Check your connection and try again.')
    }
    setSubmitting(false)
  }

  if (!ready) return <section className={`${pageWidth} py-16`} aria-busy="true"><div className="skeleton h-10 w-56" /><div className="skeleton mt-8 h-72 w-full" /></section>
  if (!lines.length) return <section className={`${pageWidth} py-16`}><h1 className="font-editorial text-4xl">Checkout</h1><PaymentBanner className="mt-6" /><p className="mt-4 text-muted">Your bag is empty.</p><Link href="/shop" className={`${primary} mt-6`}>Explore the shop</Link></section>

  const unknownErrors = Object.entries(errors).filter(([k]) => !(FIELDS as string[]).includes(k) && k !== 'discountCode')
  const countryValue = intl ? INTERNATIONAL_COUNTRY_OPTION : 'Nigeria'
  const quoteMail = `mailto:${settings.supportEmail}?subject=${encodeURIComponent('International delivery quote request')}&body=${encodeURIComponent([
    'Hello Belluxe Studios,', '', 'I would like a delivery quote for an order outside Nigeria.', '',
    'Items:', ...lines.map(l => `- ${l.p.name}${[l.p.variants[l.variant]?.color, l.size].filter(Boolean).length ? ` (${[l.p.variants[l.variant]?.color, l.size].filter(Boolean).join(' / ')})` : ''} x ${l.qty}`), '',
    'Delivery address:', [form.name.trim(), form.line1.trim(), form.line2.trim(), form.city.trim(), form.state.trim()].filter(Boolean).join(', ') || '(please add your full address, including country)', '',
    `My email: ${form.email.trim() || '(please add)'}`,
  ].join('\n'))}`
  const toFree = freeAt > 0 ? Math.max(0, freeAt - totals.subtotal) : 0

  return <section className={`${pageWidth} py-12 sm:py-16`}>
    <p className={`${kicker} text-muted`}>Secure checkout · {signedIn ? 'Signed in' : 'Guest or signed in'}</p>
    <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">Checkout</h1>
    <PaymentBanner className="mt-6" />
    {!signedIn && <p className="mt-3 text-sm text-muted">Have an account? <Link href="/login?next=%2Fcheckout" className="underline underline-offset-4">Sign in</Link> for faster checkout and order tracking. Or just continue as a guest.</p>}

    <div className="mt-8 grid gap-10 lg:grid-cols-[1.3fr_1fr]">
      <form ref={formRef} onSubmit={submit} noValidate className="order-2 grid content-start gap-8 lg:order-1">
        {(formError || unknownErrors.length > 0) && <div className="grid gap-2">
          {formError && <FormNotice kind="error">{formError}</FormNotice>}
          {unknownErrors.map(([k, v]) => <FormNotice key={k} kind="error">{v}</FormNotice>)}
          <p className="text-sm text-muted" style={plain}>Something wrong with the items? <Link href="/cart" className="underline underline-offset-4">Review your bag</Link>.</p>
        </div>}

        <fieldset className="grid gap-4">
          <legend className="mb-1 font-editorial text-2xl">Contact</legend>
          <TextField {...bind('email')} label="Email" type="email" autoComplete="email" inputMode="email" hint="Your order confirmation and tracking updates go here." />
          <TextField {...bind('name')} label="Full name" autoComplete="name" />
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className="mb-1 font-editorial text-2xl">Delivery address</legend>
          {saved.length > 1 && <div className="grid gap-1.5"><label htmlFor="saved-address" className="text-sm font-semibold">Use a saved address</label>
            <select id="saved-address" defaultValue="" onChange={e => { if (e.target.value !== '') pickSaved(Number(e.target.value)) }} className={inputClass}>
              <option value="">Choose…</option>
              {saved.map((s, i) => <option key={`${s.line1}-${i}`} value={i}>{s.line1}, {s.city}</option>)}
            </select></div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField name="country" label="Country" options={['Nigeria', INTERNATIONAL_COUNTRY_OPTION]} value={countryValue} onChange={set('country')} error={errors.country && !intl ? errors.country : undefined} />
            {!intl && <div className="grid content-start gap-1.5">
              <label htmlFor="checkout-state" className="text-sm font-semibold">State</label>
              <select id="checkout-state" name="state" value={form.state} onChange={set('state')} autoComplete="address-level1" aria-invalid={errors.state ? true : undefined} aria-describedby={errors.state ? 'checkout-state-error' : undefined} className={inputClass}>
                <option value="">Choose your state…</option>
                {NIGERIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              {errors.state && <p id="checkout-state-error" className="text-sm text-danger" style={plain}>{errors.state}</p>}
            </div>}
            {intl && <div className="sm:col-span-2 rounded-2xl border border-line bg-panel p-5" role="status" style={plain}>
              <p className="font-editorial text-xl">International orders are quoted by email</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">{settings.internationalNote || 'International delivery is quoted by email.'}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">Send us your address and the items in your bag and we will reply with a delivery quote.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a href={quoteMail} className={primary}>Email {settings.supportEmail}</a>
                <Link href="/contact" className={outline}>Contact us</Link>
              </div>
            </div>}
            {!intl && <>
              <div className="sm:col-span-2"><TextField {...bind('line1')} label="Street address" autoComplete="address-line1" /></div>
              <div className="sm:col-span-2"><TextField {...bind('line2')} label="Apartment, estate or landmark" optional autoComplete="address-line2" /></div>
              <TextField {...bind('city')} label="City or town" autoComplete="address-level2" />
              <TextField {...bind('phone')} label="Phone" type="tel" inputMode="tel" autoComplete="tel" hint="For the delivery rider." />
            </>}
          </div>
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className="mb-1 font-editorial text-2xl">Payment</legend>
          <p className="text-sm leading-relaxed text-muted">You will pay securely with Paystack. Pressing the button takes you to the payment page, and you come back here when it is done.</p>
          <p className="text-xs leading-relaxed text-muted sm:basis-full">By placing your order you agree to our <Link href="/terms" className="underline underline-offset-4">Terms of service</Link> and <Link href="/privacy" className="underline underline-offset-4">Privacy policy</Link>.</p>
          <button type="submit" disabled={submitting || quoting || Boolean(quoteError) || intl} className={`${primary} w-full sm:w-auto`}>{submitting ? 'Redirecting to payment…' : intl ? 'Quote by email for international orders' : `Pay ${money(totals.total)}`}</button>
        </fieldset>
      </form>

      <aside className="order-1 h-fit rounded-2xl border border-line p-6 lg:order-2" aria-label="Order summary" aria-busy={quoting}>
        <div className="flex items-baseline justify-between gap-3"><h2 className="font-editorial text-2xl">Order summary</h2><Link href="/cart" className="text-sm underline underline-offset-4">Edit bag</Link></div>
        {quoteError && <div className="mt-3"><FormNotice kind="error">{quoteError} <Link href="/cart" className="underline underline-offset-4">Review your bag</Link></FormNotice></div>}
        <ul className="mt-4 divide-y divide-line">{lines.map(l => {
          const over = l.qty > maxQty(l.p)
          return <li key={`${l.slug}-${l.variant}-${l.size}`} className="flex justify-between gap-3 py-3 text-sm">
            <span className="min-w-0">{l.p.name}<br /><span className="text-muted" style={plain}>{[l.p.variants[l.variant]?.color ?? l.p.reference, l.size].filter(Boolean).join(' / ')}{[l.p.variants[l.variant]?.color ?? l.p.reference, l.size].some(Boolean) ? ' · ' : ''}Qty {l.qty}</span>
              {(over || isLowStock(l.p)) && <span className="block text-xs text-warn" style={plain}>{over ? `Only ${maxQty(l.p)} available` : `Only ${l.p.stock} left`}</span>}</span>
            <span className="shrink-0">{money(l.p.price * l.qty)}</span>
          </li>
        })}</ul>

        <div className="mt-4 border-t border-line pt-4">
          {appliedCode
            ? <div className="flex items-center justify-between gap-3 rounded-xl bg-panel px-4 py-3 text-sm"><span style={plain}>Code <strong>{appliedCode}</strong> applied</span><button type="button" onClick={removeCode} className="text-sm underline underline-offset-4">Remove</button></div>
            : <div className="grid gap-2">
              <label htmlFor="discount-code" className="text-sm font-semibold">Discount code</label>
              <div className="flex gap-2">
                <input id="discount-code" name="discountCode" value={code} onChange={e => { setCode(e.target.value); if (codeMsg) setCodeMsg(null) }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void applyCode(code) } }} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={codeMsg?.kind === 'error' ? true : undefined} aria-describedby="discount-msg" className={inputClass} />
                <button type="button" onClick={() => void applyCode(code)} disabled={!code.trim() || applying} className={outline}>{applying ? '…' : 'Apply'}</button>
              </div>
              {offered && <button type="button" onClick={() => { setCode(offered); void applyCode(offered) }} className="justify-self-start text-left text-sm underline underline-offset-4" style={plain}>Use your welcome code {offered}</button>}
            </div>}
          <p id="discount-msg" role={codeMsg?.kind === 'error' ? 'alert' : 'status'} className={`mt-2 text-sm ${codeMsg?.kind === 'error' ? 'text-danger' : 'text-ok'} ${codeMsg ? '' : 'sr-only'}`} style={plain}>{codeMsg?.text}</p>
        </div>

        {signedIn && credit > 0 && <label htmlFor="use-credit" className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-panel px-4 py-3 text-sm" style={plain}>
          <input id="use-credit" type="checkbox" checked={useCredit} onChange={e => setUseCredit(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-ink" />
          <span>Use my {money(credit)} credit<span className="block text-xs text-muted">Referral credit comes off your total. Anything left stays in your account.</span></span>
        </label>}

        <dl className="mt-4 grid gap-1.5 text-sm" style={plain}>
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div>
          <div className="flex justify-between"><dt>Shipping</dt><dd>{intl ? 'Quoted by email' : totals.shipping > 0 ? money(totals.shipping) : 'Free'}</dd></div>
          {totals.discount > 0 && <div className="flex justify-between text-ok"><dt>Discount</dt><dd>-{money(totals.discount)}</dd></div>}
          {totals.creditUsed > 0 && <div className="flex justify-between text-ok"><dt>Referral credit</dt><dd>-{money(totals.creditUsed)}</dd></div>}
          <div className="mt-1 flex items-baseline justify-between border-t border-line pt-2"><dt className="font-display uppercase">Total</dt><dd className="font-editorial text-2xl">{intl ? 'On quote' : money(totals.total)}</dd></div>
        </dl>

        {freeAt > 0 && !intl && <div className="mt-4 rounded-xl bg-panel p-4">
          <p className="text-sm" style={plain}>{toFree > 0 ? `Add ${money(toFree)} more for free shipping.` : 'Free shipping unlocked.'}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Progress to free shipping" aria-valuemin={0} aria-valuemax={freeAt} aria-valuenow={Math.min(totals.subtotal, freeAt)}><div className="h-full rounded-full bg-ink transition-[width] duration-500 ease-out" style={{ width: `${Math.min(100, (totals.subtotal / freeAt) * 100)}%` }} /></div>
        </div>}
        <p className="mt-3 text-xs text-muted">Shipping {money(settings.shippingLagos)} within Lagos, {money(settings.shippingNigeria)} to other Nigerian states{freeAt > 0 ? `, free on orders over ${money(freeAt)}` : ''}. International delivery is quoted by email. Prices in Nigerian naira.</p>
      </aside>
    </div>
  </section>
}
