'use client'

// Checkout: contact + delivery address + discount code -> POST /api/checkout -> redirect to the payment page.
// Prices are NEVER sent. The bag only contributes (slug, colour, size, qty); the server re-prices everything,
// and previewQuoteAction asks the same pricing code for the totals shown here (discount code, shipping, total).
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { hideOverlay, showOverlay } from '@/components/auth-overlay'
import { useBag } from '@/components/bag-context'
import { useMarket } from '@/components/market-context'
import { FormNotice, SelectField, TextField } from '@/components/form-fields'
import { INTERNATIONAL_COUNTRY_OPTION, NIGERIAN_STATES, canonicalState, isNigeria, shippingFor, shippingZone } from '@/lib/shipping'
import { money } from '@/components/money'
import { Spinner, SubmitButton } from '@/components/spinner'
import { isLowStock, maxQty } from '@/components/stock'
import { useToast } from '@/components/toast'
import { checkClass, inputClass, kicker, outline, pageWidth, plain, primary, productTitle } from '@/components/ui'
import { postJson } from '@/lib/post-json'
import type { Address, StoreSettings } from '@/lib/types'
import { previewQuoteAction, type QuotePreview } from './_actions/checkout'
import { PaymentBanner } from './payment-banner'

type Form = { email: string; name: string; line1: string; line2: string; city: string; state: string; country: string; phone: string }
type Prefill = { email?: string; name?: string; address?: Partial<Address> }
type Mode = 'delivery' | 'pickup'
type Totals = { subtotal: number; shipping: number; discount: number; creditUsed: number; total: number }

const FIELDS: (keyof Form)[] = ['email', 'name', 'line1', 'line2', 'city', 'state', 'country', 'phone']
const FIELD_ALIASES: Record<string, string> = {
  'address.line1': 'line1', 'address.line2': 'line2', 'address.city': 'city', 'address.state': 'state', 'address.country': 'country', 'address.phone': 'phone',
  address: 'line1', code: 'discountCode', discount: 'discountCode',
}
const QUOTE_ERROR = 'Could not calculate delivery. Check the address and try again.'
const PAY_ERROR = 'Could not start payment. You have not been charged.'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

// Three steps. Each step owns a set of fields; "Continue" only validates the current step.
const STEPS = [
  { id: 'contact', label: 'Contact', fields: ['email', 'name'] },
  { id: 'delivery', label: 'Delivery', fields: ['country', 'state', 'line1', 'line2', 'city', 'phone'] },
  { id: 'payment', label: 'Payment', fields: ['discountCode'] },
] as const
// Required details counted by the progress meter (country is always valid once Nigeria is chosen).
const REQUIRED: (keyof Form)[] = ['email', 'name', 'state', 'line1', 'city', 'phone']
const REQUIRED_PICKUP: (keyof Form)[] = ['email', 'name']
const stepOf = (key: string) => Math.max(0, STEPS.findIndex(s => (s.fields as readonly string[]).includes(key)))
const Tick = () => <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>

/** Server field errors may use several key styles ("address.city", "city"); fold them onto our input names. */
function normalizeErrors(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value) out[FIELD_ALIASES[key] ?? key.replace(/^address\./, '')] = value
  }
  return out
}

function validate(f: Form, pickup = false): Record<string, string> {
  const e: Record<string, string> = {}
  if (!EMAIL.test(f.email.trim())) e.email = 'Enter a valid email address.'
  if (f.name.trim().length < 2) e.name = pickup ? 'Enter the name the order will be collected under.' : 'Enter the recipient’s full name.'
  if (pickup) {
    // Collecting in person needs no address. A phone number is optional, but must be real if given.
    if (f.phone.trim() && (f.phone.match(/\d/g)?.length ?? 0) < 7) e.phone = 'Enter a valid phone number, or leave it empty.'
    return e
  }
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
  const { ready, lines, subtotal, gift, note } = useBag()
  const { market, name: marketName, currency, setMarket } = useMarket()
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast
  const a = prefill.address
  const [form, setForm] = useState<Form>({
    email: prefill.email ?? '', name: prefill.name ?? '', line1: a?.line1 ?? '', line2: a?.line2 ?? '',
    city: a?.city ?? '', state: canonicalState(a?.state), country: isNigeria(a?.country) ? 'Nigeria' : INTERNATIONAL_COUNTRY_OPTION, phone: a?.phone ?? '',
  })
  // Store pickup: no address, no shipping fee. Only offered when the owner has switched it on in Admin > Settings.
  const [mode, setMode] = useState<Mode>('delivery')
  const pickup = mode === 'pickup' && settings.pickupEnabled
  // Outside Nigeria nothing is priced here: international delivery is quoted by email.
  const intl = !pickup && !isNigeria(form.country)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [step, setStep] = useState(0)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const firstStep = useRef(true)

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
    previewQuoteAction({ lines: payloadRef.current, discountCode: appliedCode, email: emailRef.current || undefined, useCredit: signedIn && useCredit, address: pickup ? {} : { country: form.country, state: form.state }, fulfilment: pickup ? 'pickup' : 'delivery' })
      .then(res => {
        if (!alive || id !== seq.current) return
        setQuoting(false)
        if (res.ok) { setQuote(res); setQuoteError('') }
        else if (appliedCode) { setAppliedCode(undefined); setCodeMsg({ kind: 'error', text: res.error }) }
        else { setQuote(null); setQuoteError(res.error); toastRef.current.error(QUOTE_ERROR) }
      })
      .catch(() => {
        if (!alive || id !== seq.current) return
        setQuoting(false)
        setQuoteError('We could not confirm your total. Please refresh the page and try again.')
        toastRef.current.error(QUOTE_ERROR)
      })
    return () => { alive = false }
  }, [ready, linesKey, appliedCode, useCredit, signedIn, intl, pickup, form.country, form.state])

  // After a failed payment redirect the browser may restore this page from its back/forward cache.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) { setSubmitting(false); hideOverlay() } }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  useEffect(() => { formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus() }, [errors])

  // Move to the new step's heading so screen readers announce it and phones scroll back to the top of the step.
  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return }
    headingRef.current?.focus({ preventScroll: true })
    headingRef.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [step])

  // Live completeness (drives the progress meter and the step ticks; error text only shows after "Continue").
  const live = validate(form, pickup)
  const required = pickup ? REQUIRED_PICKUP : REQUIRED
  const filled = required.filter(k => !live[k]).length
  const contactOk = !live.email && !live.name
  const deliveryOk = pickup ? !live.phone : !live.state && !live.line1 && !live.city && !live.phone && !intl
  const stepOk = [contactOk, deliveryOk, contactOk && deliveryOk]
  const canOpen = (i: number) => i <= step || stepOk.slice(0, i).every(Boolean)

  const set = (key: keyof Form) => (e: { target: { value: string } }) => {
    setForm(f => ({ ...f, [key]: e.target.value }))
    if (errors[key]) {
      const { [key]: _gone, ...rest } = errors
      setErrors(rest)
      if (Object.keys(rest).length === 0) setFormError('') // last highlighted field fixed: drop the banner too
    }
  }
  const bind = (key: keyof Form) => ({ name: key, value: form[key], onChange: set(key), error: errors[key] })

  const freeAt = settings.freeShippingThreshold
  const estimatedShipping = lines.length === 0 || pickup ? 0 : shippingFor(shippingZone(form), subtotal, settings) ?? 0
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
    let res: QuotePreview
    try {
      res = await previewQuoteAction({ lines: payloadRef.current, discountCode: value, email: form.email.trim() || undefined, useCredit: signedIn && useCredit, address: pickup ? {} : { country: form.country, state: form.state }, fulfilment: pickup ? 'pickup' : 'delivery' })
    } catch {
      setApplying(false)
      setCodeMsg({ kind: 'error', text: 'We could not check that code. Please try again.' })
      toast.error('Could not apply the code. Check your connection and try again.')
      return
    }
    setApplying(false)
    if (!res.ok) { setCodeMsg({ kind: 'error', text: res.error }); return }
    if (res.discount <= 0) { setCodeMsg({ kind: 'error', text: 'That code does not reduce this order.' }); return }
    setQuote(res)
    setAppliedCode(res.discountCode ?? value)
    setCode('')
    setCodeMsg({ kind: 'ok', text: `Code applied. You save ${money(res.discount)}.` })
    toast.success('Discount code applied.')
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

  /** Validate only the current step; on success move forward, otherwise show that step's errors. */
  function chooseMode(m: Mode) {
    if (m === mode) return
    setMode(m); setErrors({}); setFormError('')
  }
  function goNext() {
    const all = validate(form, pickup)
    const mine = Object.fromEntries(Object.entries(all).filter(([k]) => (STEPS[step].fields as readonly string[]).includes(k)))
    if (Object.keys(mine).length) { setErrors(mine); setFormError('Please complete the highlighted fields to continue.'); return }
    if (step === 1 && intl) return
    setErrors({}); setFormError('')
    setStep(s => Math.min(2, s + 1))
  }
  function goTo(i: number) {
    if (i === step || !canOpen(i)) return
    setErrors({}); setFormError(''); setStep(i)
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (submitting || !lines.length || intl) return
    if (step < 2) { goNext(); return } // Enter on an earlier step continues instead of paying
    const local = validate(form, pickup)
    if (Object.keys(local).length) {
      setErrors(local); setFormError('Some details are missing. Please complete the highlighted fields.')
      setStep(Math.min(...Object.keys(local).map(stepOf)))
      return
    }
    setSubmitting(true)
    setFormError('')
    setErrors({})
    showOverlay('Taking you to payment…')
    const res = await postJson<{ ok?: boolean; checkoutUrl?: unknown }>('/api/checkout', {
      lines: payloadRef.current,
      email: form.email.trim(),
      name: form.name.trim(),
      ...(pickup ? { fulfilment: 'pickup' } : {}),
      address: pickup ? (form.phone.trim() ? { phone: form.phone.trim() } : {}) : { line1: form.line1.trim(), ...(form.line2.trim() ? { line2: form.line2.trim() } : {}), city: form.city.trim(), state: form.state.trim(), country: form.country.trim(), phone: form.phone.trim() },
      discountCode: appliedCode ?? (code.trim() || undefined),
      ...(signedIn && useCredit ? { useCredit: true } : {}),
      ...(gift ? { gift: true } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    }, { fallbackError: 'Something went wrong on our side. Please try again in a moment.', timeoutMs: 30000 })
    const url = res.ok && res.data?.ok === true ? safeCheckoutUrl(res.data.checkoutUrl) : null
    if (url) { window.location.assign(url); return } // stay in the "submitting" state (and the overlay) while the browser leaves
    hideOverlay() // never leave the overlay up after a failure
    const fieldErrors = res.ok ? {} : normalizeErrors(res.fieldErrors)
    if (fieldErrors.discountCode) setCodeMsg({ kind: 'error', text: fieldErrors.discountCode })
    setErrors(fieldErrors)
    const known = Object.keys(fieldErrors).filter(k => STEPS.some(s => (s.fields as readonly string[]).includes(k)))
    if (known.length) setStep(Math.min(...known.map(stepOf)))
    setFormError(res.ok ? 'We could not start your payment. Please try again.' : res.error)
    // Validation problems stay inline only. Anything else (network, server, payment provider) also gets a toast.
    if (Object.keys(fieldErrors).length === 0) toast.error(PAY_ERROR)
    setSubmitting(false)
  }

  if (!ready) return <section className={`${pageWidth} py-16`} aria-busy="true"><div className="skeleton h-10 w-56" /><div className="skeleton mt-8 h-72 w-full" /></section>
  // Online checkout is built for Nigerian delivery and naira payment. Until the international order flow opens, a shopper browsing
  // in another market is told so here instead of being charged the wrong amount. (The server prices every order in naira regardless.)
  // Orders paused from Admin > Settings (payments not live yet). The server refuses orders too; this is the explanation.
  if (settings.ordersPaused) return <section className={`${pageWidth} py-12 sm:py-20`}>
    <div className="mx-auto max-w-xl text-center">
      <p className={`${kicker} text-muted`}>Checkout</p>
      <h1 className="mt-3 font-editorial text-4xl">Online orders open soon</h1>
      <p className="mt-4 text-muted" style={plain}>We are getting payments ready, so the shop is not taking orders yet and prices are not shown. To order now, write to <a className="underline underline-offset-4" href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a>.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/shop" className={primary}>Keep browsing</Link></div>
    </div>
  </section>
  if (market !== 'NG') return <section className={`${pageWidth} py-12 sm:py-20`}>
    <div className="mx-auto max-w-xl text-center">
      <p className={`${kicker} text-muted`}>Checkout</p>
      <h1 className="mt-3 font-editorial text-4xl">Orders to {marketName} open soon</h1>
      <p className="mt-4 text-muted" style={plain}>We are setting up delivery and payment in {currency}. Your bag is saved. To order now, write to <a className="underline underline-offset-4" href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a> and we will arrange it with you, or switch to the Nigerian store, which delivers within Nigeria and is priced in naira.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/cart" className={outline}>Back to bag</Link><button type="button" className={primary} onClick={() => setMarket('NG')}>Shop in Nigeria (₦)</button></div>
    </div>
  </section>
  if (!lines.length) return <section className={`${pageWidth} py-12 sm:py-20`}>
    <div className="mx-auto max-w-xl text-center">
      <p className={`${kicker} text-muted`}>Checkout</p>
      <h1 className="mt-4 font-editorial text-4xl sm:text-5xl">Your bag is empty</h1>
      <PaymentBanner className="mt-6 text-left" />
      <p className="mt-4 text-muted" style={plain}>Add a piece to your bag and it will wait for you here. Nothing is charged until you confirm payment.</p>
      <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row"><Link href="/shop" className={primary}>Continue shopping</Link><Link href="/track-order" className={outline}>Track an order</Link></div>
      <ul className="mx-auto mt-9 grid max-w-md gap-2 border-t border-line pt-6 text-left text-sm text-muted" style={plain}>
        <li className="flex gap-2"><span aria-hidden="true">—</span>Secure payment through Paystack by card, bank transfer or USSD.</li>
        <li className="flex gap-2"><span aria-hidden="true">—</span>{settings.freeShippingThreshold > 0 ? `Free delivery in Nigeria on orders of ${money(settings.freeShippingThreshold)} or more.` : 'Delivery across Nigeria, with tracking by email.'}</li>
        <li className="flex gap-2"><span aria-hidden="true">—</span>Returns within 14 days on unworn pieces.</li>
      </ul>
    </div>
  </section>

  const unknownErrors = Object.entries(errors).filter(([k]) => !(FIELDS as string[]).includes(k) && k !== 'discountCode' && k !== 'note')
  const countryValue = intl ? INTERNATIONAL_COUNTRY_OPTION : 'Nigeria'
  const quoteMail = `mailto:${settings.supportEmail}?subject=${encodeURIComponent('International delivery quote request')}&body=${encodeURIComponent([
    'Hello Belluxe Studios,', '', 'I would like a delivery quote for an order outside Nigeria.', '',
    'Items:', ...lines.map(l => `- ${l.p.name}${[l.p.variants[l.variant]?.color, l.size].filter(Boolean).length ? ` (${[l.p.variants[l.variant]?.color, l.size].filter(Boolean).join(' / ')})` : ''} x ${l.qty}`), '',
    'Delivery address:', [form.name.trim(), form.line1.trim(), form.line2.trim(), form.city.trim(), form.state.trim()].filter(Boolean).join(', ') || '(please add your full address, including country)', '',
    `My email: ${form.email.trim() || '(please add)'}`,
  ].join('\n'))}`
  const toFree = freeAt > 0 ? Math.max(0, freeAt - totals.subtotal) : 0
  const pct = Math.round((filled / required.length) * 100)
  const itemCount = lines.reduce((n, l) => n + l.qty, 0)
  const lastStep = step === 2
  const addressLine = [form.line1, form.line2, form.city, form.state].map(s => s.trim()).filter(Boolean).join(', ')

  // [animation:none]: the site's section reveal animation leaves a transform behind, which would pin the "fixed" action bar to the page bottom instead of the screen.
  return <section className={`${pageWidth} pb-32 pt-8 animate-none! sm:py-16 lg:pb-16`}>
    <p className={`${kicker} text-muted`}>Secure checkout · {signedIn ? 'Signed in' : 'Guest or signed in'}</p>
    <h1 className="mt-2 font-editorial text-3xl leading-[1.02] sm:mt-3 sm:text-5xl">Checkout</h1>
    <PaymentBanner className="mt-4" />

    {/* Progress: stays pinned under the site header on phones so people always see where they are. */}
    <div className="sticky top-(--header-h) z-20 -mx-5 mt-5 border-b border-line/60 bg-paper px-5 py-3 sm:-mx-9 sm:px-9 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none">
      <ol aria-label="Checkout progress" className="flex items-center gap-2">
        {STEPS.map((s, i) => {
          const done = i < step && stepOk[i]
          const current = i === step
          return <li key={s.id} className={`flex items-center gap-2 ${i < STEPS.length - 1 ? 'flex-1' : ''}`}>
            <button type="button" onClick={() => goTo(i)} disabled={!canOpen(i) && !current} aria-current={current ? 'step' : undefined} className="flex min-h-11 items-center gap-2 rounded-full pr-1 text-left disabled:cursor-not-allowed disabled:opacity-60">
              <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold transition-colors ${done ? 'border-brand bg-brand text-on-brand' : current ? 'border-ink text-ink' : 'border-line text-muted'}`}>{done ? <Tick /> : i + 1}</span>
              <span className={`text-sm ${current ? 'font-semibold' : 'text-muted'} ${current ? '' : 'max-sm:sr-only'}`} style={plain}>{i === 1 && pickup ? 'Pickup' : s.label}{done && <span className="sr-only"> (complete)</span>}</span>
            </button>
            {i < STEPS.length - 1 && <span aria-hidden="true" className={`h-px flex-1 transition-colors ${i < step ? 'bg-ink' : 'bg-line'}`} />}
          </li>
        })}
      </ol>
      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted" style={plain}>
        <span aria-live="polite">Step {step + 1} of {STEPS.length} · {step === 1 && pickup ? 'Pickup' : STEPS[step].label}</span>
        <span>{filled} of {required.length} details complete</span>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Checkout details completed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><div className="h-full rounded-full bg-brand-ink transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} /></div>
    </div>

    {/* Phones: the order summary folds away so the form is the first thing people see. */}
    <button type="button" onClick={() => setSummaryOpen(o => !o)} aria-expanded={summaryOpen} aria-controls="order-summary" className="mt-4 flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-line px-4 text-sm lg:hidden">
      <span className="flex items-center gap-2"><span aria-hidden="true" className={`inline-block transition-transform ${summaryOpen ? 'rotate-180' : ''}`}>▾</span>Order summary<span className="sr-only">, {summaryOpen ? 'hide' : 'show'}</span><span className="text-muted">({itemCount})</span></span>
      <span className="font-semibold">{intl ? 'On quote' : money(totals.total)}</span>
    </button>

    <div className="mt-5 grid gap-6 lg:mt-8 lg:grid-cols-[1.3fr_1fr] lg:gap-10">
      <form id="checkout-form" ref={formRef} onSubmit={submit} noValidate className="order-2 grid content-start gap-6 lg:order-1">
        {(formError || unknownErrors.length > 0) && <div className="grid gap-2" role="alert">
          {formError && <FormNotice kind="error">{formError}</FormNotice>}
          {unknownErrors.map(([k, v]) => <FormNotice key={k} kind="error">{v}</FormNotice>)}
          {unknownErrors.length > 0 && <p className="text-sm text-muted" style={plain}>Something wrong with the items? <Link href="/cart" className="underline underline-offset-4">Review your bag</Link>.</p>}
        </div>}

        {step === 0 && <fieldset className="grid gap-4">
          <legend className="sr-only">Contact</legend>
          <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-40 font-editorial text-2xl outline-none">1. Contact</h2>
          {!signedIn && <p className="-mt-2 text-sm text-muted" style={plain}>Have an account? <Link href="/login?next=%2Fcheckout" className="underline underline-offset-4">Sign in</Link> for faster checkout, or continue as a guest.</p>}
          <TextField {...bind('email')} label="Email" type="email" autoComplete="email" inputMode="email" hint="Your order confirmation and tracking updates go here." />
          <TextField {...bind('name')} label="Full name" autoComplete="name" />
        </fieldset>}

        {step === 1 && <fieldset className="grid gap-4">
          <legend className="sr-only">{pickup ? 'Store pickup' : 'Delivery address'}</legend>
          <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-40 font-editorial text-2xl outline-none">2. {settings.pickupEnabled ? 'Delivery method' : 'Delivery address'}</h2>
          {settings.pickupEnabled && <div role="radiogroup" aria-label="Delivery method" className="grid gap-3 sm:grid-cols-2">
            {([['delivery', 'Home delivery', 'We deliver to your address.'], ['pickup', 'Store pickup', 'Collect from our store. Free.']] as const).map(([v, t, d]) => <label key={v} className={`flex min-h-16 cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${mode === v ? 'border-ink bg-panel' : 'border-line hover:bg-panel'}`} style={plain}>
              <input type="radio" name="fulfilment" value={v} checked={mode === v} onChange={() => chooseMode(v)} className="mt-1 size-5 shrink-0 accent-ink" />
              <span className="min-w-0"><span className="block font-semibold">{t}</span><span className="block text-sm text-muted">{d}</span></span>
            </label>)}
          </div>}
          {pickup && <>
            <div className="rounded-2xl border border-line bg-panel p-5" style={plain}>
              <p className="text-xs uppercase tracking-wide text-muted">Collect from</p>
              <p className="mt-1 whitespace-pre-line break-words font-semibold">{settings.pickupAddress || 'Belluxe Studios'}</p>
              {!settings.pickupAddress && <p className="mt-1 text-sm text-muted">We will email you the pickup address with your order confirmation.</p>}
              {settings.pickupHours && <p className="mt-2 text-sm text-muted">Opening hours: {settings.pickupHours}</p>}
              <p className="mt-3 text-sm leading-relaxed">Complete your order and payment now. <strong>Please wait for our “ready for collection” email before you visit the store</strong>, so your order is packed and waiting for you.</p>
            </div>
            <TextField {...bind('phone')} label="Phone" optional type="tel" inputMode="tel" autoComplete="tel" hint="So we can reach you when your order is ready." />
          </>}
          {!pickup && saved.length > 1 && <SelectField label="Use a saved address" placeholder="Choose…" defaultValue="" options={saved.map((x, i) => ({ value: String(i), label: `${x.line1}, ${x.city}` }))} onChange={e => { if (e.target.value !== '') pickSaved(Number(e.target.value)) }} />}
          {!pickup && <div className="grid gap-4 sm:grid-cols-2">
            <SelectField name="country" label="Country" options={['Nigeria', INTERNATIONAL_COUNTRY_OPTION]} value={countryValue} onChange={set('country')} error={errors.country && !intl ? errors.country : undefined} />
            {!intl && <SelectField name="state" label="State" placeholder="Choose your state…" autoComplete="address-level1" options={NIGERIAN_STATES} value={form.state} onChange={set('state')} error={errors.state} />}
            {intl && <div className="rounded-2xl border border-line bg-panel p-5 sm:col-span-2" role="status" style={plain}>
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
          </div>}
        </fieldset>}

        {step === 2 && <fieldset className="grid gap-5">
          <legend className="sr-only">Review and pay</legend>
          <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-40 font-editorial text-2xl outline-none">3. Review and pay</h2>

          <div className="grid gap-3 text-sm" style={plain}>
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-line p-4"><div className="min-w-0"><p className="text-xs uppercase tracking-wide text-muted">Contact</p><p className="mt-1 break-words">{form.name.trim()}<br />{form.email.trim()}</p></div><button type="button" onClick={() => goTo(0)} className="shrink-0 underline underline-offset-4">Edit</button></div>
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-line p-4"><div className="min-w-0"><p className="text-xs uppercase tracking-wide text-muted">{pickup ? 'Collect from' : 'Deliver to'}</p>{pickup ? <><p className="mt-1 whitespace-pre-line break-words">{settings.pickupAddress || 'Belluxe Studios (we will email the address)'}</p>{settings.pickupHours && <p className="text-muted">{settings.pickupHours}</p>}{form.phone.trim() && <p className="text-muted">{form.phone.trim()}</p>}</> : <p className="mt-1 break-words">{addressLine}<br />{form.phone.trim()}</p>}</div><button type="button" onClick={() => goTo(1)} className="shrink-0 underline underline-offset-4">Edit</button></div>
            {(gift || note.trim()) && <div className="flex items-start justify-between gap-3 rounded-2xl border border-line p-4"><div className="min-w-0"><p className="text-xs uppercase tracking-wide text-muted">{gift ? 'Gift order' : 'Order note'}</p>{note.trim() && <p className="mt-1 break-words" style={plain}>{note.trim()}</p>}{gift && !note.trim() && <p className="mt-1 text-muted" style={plain}>Marked as a gift.</p>}{errors.note && <p role="alert" className="mt-1 text-sm text-danger" style={plain}>{errors.note}</p>}</div><Link href="/cart" className="shrink-0 underline underline-offset-4">Edit</Link></div>}
          </div>

          {/* Discount code and referral credit sit right before paying so nobody misses them on a phone. */}
          <div className="grid gap-3 rounded-2xl border border-line p-4">
            {appliedCode
              ? <div className="flex items-center justify-between gap-3 rounded-xl bg-panel px-4 py-3 text-sm"><span style={plain}>Code <strong>{appliedCode}</strong> applied</span><button type="button" onClick={removeCode} className="text-sm underline underline-offset-4">Remove</button></div>
              : <div className="grid gap-2">
                <label htmlFor="discount-code" className="text-sm font-semibold">Discount code</label>
                <div className="flex gap-2">
                  <input id="discount-code" name="discountCode" value={code} onChange={e => { setCode(e.target.value); if (codeMsg) setCodeMsg(null) }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void applyCode(code) } }} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={codeMsg?.kind === 'error' ? true : undefined} aria-describedby="discount-msg" className={inputClass} />
                  <SubmitButton type="button" pending={applying} pendingLabel="Applying…" onClick={() => void applyCode(code)} disabled={!code.trim()} className={outline}>Apply</SubmitButton>
                </div>
                {offered && <button type="button" onClick={() => { setCode(offered); void applyCode(offered) }} className="justify-self-start text-left text-sm underline underline-offset-4" style={plain}>Use your welcome code {offered}</button>}
              </div>}
            <p id="discount-msg" role={codeMsg?.kind === 'error' ? 'alert' : 'status'} className={`text-sm ${codeMsg?.kind === 'error' ? 'text-danger' : 'text-ok'} ${codeMsg ? '' : 'sr-only'}`} style={plain}>{codeMsg?.text}</p>
            {signedIn && credit > 0 && <label htmlFor="use-credit" className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-panel px-4 py-3 text-sm" style={plain}>
              <input id="use-credit" type="checkbox" checked={useCredit} onChange={e => setUseCredit(e.target.checked)} className={`mt-0.5 ${checkClass}`} />
              <span>Use my {money(credit)} credit<span className="block text-xs text-muted">Referral credit comes off your total. Anything left stays in your account.</span></span>
            </label>}
          </div>

          {pickup && <FormNotice kind="info">This is a store pickup order. After you pay, wait for the “ready for collection” email before visiting the store.</FormNotice>}
          <p className="text-sm leading-relaxed text-muted">You will pay securely with Paystack. Pressing the button takes you to the payment page, and you come back here when it is done.</p>
          <p className="text-xs leading-relaxed text-muted">By placing your order you agree to our <Link href="/terms" className="underline underline-offset-4">Terms of service</Link> and <Link href="/privacy" className="underline underline-offset-4">Privacy policy</Link>.</p>
        </fieldset>}

        {/* Action bar: pinned to the bottom on phones so the next step is always one thumb-tap away. */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line/60 bg-paper/95 px-5 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-9 lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          <div className="mx-auto flex max-w-[1600px] items-center gap-3">
            {step > 0 && <button type="button" onClick={() => goTo(step - 1)} className={`${outline} shrink-0 px-5`}>Back</button>}
            <div className={`min-w-0 flex-1 lg:hidden ${lastStep ? 'sr-only' : ''}`} style={plain}><p className="text-xs text-muted">Total</p><p className="truncate font-semibold">{intl ? 'On quote' : money(totals.total)}</p></div>
            {lastStep
              ? <SubmitButton pending={submitting} pendingLabel="Redirecting…" disabled={quoting || Boolean(quoteError) || intl} className={`${primary} min-w-0 flex-1 sm:min-w-56 sm:flex-none`}>{intl ? 'Quote by email' : <>Pay {money(totals.total)}</>}</SubmitButton>
              : <button type="button" onClick={goNext} disabled={step === 1 && intl} className={`${primary} shrink-0 sm:min-w-56`}>{step === 0 ? 'Continue to delivery' : 'Continue to payment'}</button>}
          </div>
        </div>
      </form>

      <aside id="order-summary" className={`order-1 h-fit rounded-2xl border border-line p-5 sm:p-6 lg:sticky lg:top-24 lg:order-2 lg:block ${summaryOpen ? 'block' : 'hidden'}`} aria-label="Order summary" aria-busy={quoting}>
        <div className="flex items-baseline justify-between gap-3"><h2 className="font-editorial text-2xl">Order summary</h2><Link href="/cart" className="text-sm underline underline-offset-4">Edit bag</Link></div>
        {quoteError && <div className="mt-3"><FormNotice kind="error">{quoteError} <Link href="/cart" className="underline underline-offset-4">Review your bag</Link></FormNotice></div>}
        <ul className="mt-4 divide-y divide-line">{lines.map(l => {
          const over = l.qty > maxQty(l.p)
          return <li key={`${l.slug}-${l.variant}-${l.size}`} className="flex justify-between gap-3 py-3 text-sm">
            <span className="min-w-0">{productTitle(l.p)}<br /><span className="text-muted" style={plain}>{[l.p.variants[l.variant]?.color ?? l.p.reference, l.size].filter(Boolean).join(' / ')}{[l.p.variants[l.variant]?.color ?? l.p.reference, l.size].some(Boolean) ? ' · ' : ''}Qty {l.qty}</span>
              {(over || isLowStock(l.p)) && <span className="block text-xs text-warn" style={plain}>{over ? `Only ${maxQty(l.p)} available` : `Only ${l.p.stock} left`}</span>}</span>
            <span className="shrink-0">{money(l.p.price * l.qty)}</span>
          </li>
        })}</ul>

        <dl className={`mt-4 grid gap-1.5 border-t border-line pt-4 text-sm transition-opacity motion-reduce:transition-none ${quoting ? 'opacity-60' : ''}`} style={plain}>
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div>
          <div className="flex justify-between"><dt>Shipping</dt><dd>{pickup ? 'Free (store pickup)' : intl ? 'Quoted by email' : totals.shipping > 0 ? money(totals.shipping) : 'Free'}</dd></div>
          {totals.discount > 0 && <div className="flex justify-between text-ok"><dt>Discount</dt><dd>-{money(totals.discount)}</dd></div>}
          {totals.creditUsed > 0 && <div className="flex justify-between text-ok"><dt>Referral credit</dt><dd>-{money(totals.creditUsed)}</dd></div>}
          <div className="mt-1 flex items-baseline justify-between border-t border-line pt-2"><dt className="flex items-center gap-2 font-display uppercase">Total<span aria-hidden="true" className="inline-grid size-4 place-items-center">{quoting && <Spinner />}</span></dt><dd className="font-editorial text-2xl">{intl ? 'On quote' : money(totals.total)}</dd></div>
        </dl>

        {freeAt > 0 && !intl && !pickup && <div className="mt-4 rounded-xl bg-panel p-4">
          <p className="text-sm" style={plain}>{toFree > 0 ? `Add ${money(toFree)} more for free shipping.` : 'Free shipping unlocked.'}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Progress to free shipping" aria-valuemin={0} aria-valuemax={freeAt} aria-valuenow={Math.min(totals.subtotal, freeAt)}><div className="h-full rounded-full bg-brand-ink transition-[width] duration-500 ease-out" style={{ width: `${Math.min(100, (totals.subtotal / freeAt) * 100)}%` }} /></div>
        </div>}
        {pickup ? <p className="mt-3 text-xs text-muted">Store pickup has no shipping fee. Prices in Nigerian naira.</p> : <p className="mt-3 text-xs text-muted">Shipping {money(settings.shippingLagos)} within Lagos, {money(settings.shippingNigeria)} to other Nigerian states{freeAt > 0 ? `, free on orders over ${money(freeAt)}` : ''}. International delivery is quoted by email. Prices in Nigerian naira.</p>}
      </aside>
    </div>
  </section>
}
