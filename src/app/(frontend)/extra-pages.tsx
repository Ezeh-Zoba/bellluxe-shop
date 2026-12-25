'use client'

// Shared page furniture (Ico, Card, PageHead, pageWrap), the newsletter band, the contact page and the FAQ.
// Sign-in, account, checkout and order confirmation are server-rendered routes now:
// see login/, signup/, account/, checkout/ and order-confirmation/ next to this file.
import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { SelectField } from '@/components/form-fields'
import { controlClass, textareaClass } from '@/components/ui'
import { money } from '@/components/money'
import { readNewsletter, subscribeToNewsletter, writeNewsletter } from '@/components/newsletter-client'
import { SubmitButton } from '@/components/spinner'
import { useToast } from '@/components/toast'
import { CONTACT_EMAIL, TIKTOK_HANDLE, TIKTOK_URL } from '@/lib/brand-contact'
import { postJson } from '@/lib/post-json'
import type { StoreSettings } from '@/lib/types'

const kicker = 'font-display text-xs font-medium uppercase tracking-[.18em]'
const button = 'font-display uppercase inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-medium transition-all duration-200 active:scale-[.98]'
const primary = `${button} bg-brand text-on-brand hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50`
const input = controlClass
const plain = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
const pill = 'font-display uppercase inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm transition-all active:scale-[.98]'
const pillPrimary = `${pill} bg-brand text-on-brand hover:opacity-85 disabled:opacity-50`
const pillOutline = `${pill} border border-line hover:bg-panel`
const inputBase = controlClass

const ICONS: Record<string, string> = {
  tiktok: 'M14 3v11.2a3.7 3.7 0 1 1-3.7-3.7M14 3c.3 2.5 2 4.3 4.7 4.6', mail: 'M3 6h18v12H3ZM3 7l9 7 9-7', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2', check: 'M5 12l5 5 9-10', chev: 'M9 6l6 6-6 6',
  bag: 'M6 8h12l1 13H5ZM9 8a3 3 0 0 1 6 0', truck: 'M3 6h11v10H3ZM14 10h4l3 3v3h-7ZM7 19a1.5 1.5 0 1 0 0-.1ZM17 19a1.5 1.5 0 1 0 0-.1Z',
  pin: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z', user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4', ruler: 'M3 17 17 3l4 4L7 21ZM8 12l2 2M11 9l2 2M14 6l2 2', ret: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h0', box: 'M3 7l9-4 9 4v10l-9 4-9-4ZM3 7l9 4 9-4M12 11v10', card: 'M3 6h18v12H3ZM3 10h18', help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h0',
  edit: 'M4 20h4L19 9l-4-4L4 16Z', tag: 'M3 12V3h9l9 9-9 9Z', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6Z', spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
}
export function Ico({ n, size = 20, className = '' }: { n: string; size?: number; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}><path d={ICONS[n] ?? ''} /></svg>
}
/**
 * Sample-content gate for the client pages. The "Mock mode" badge (DevBanner) is rendered by the server layout only
 * when a service is mocked and dev tools are allowed, so its presence in the DOM is the single source of truth.
 * Default is "off": live and production builds never show sample notes, even for a frame.
 */
const noopSubscribe = () => () => {}
export function useSampleMode(): boolean {
  return useSyncExternalStore(noopSubscribe, () => Boolean(document.querySelector('aside[aria-label="Mock services are active"]')), () => false)
}
/** An editor-facing "this copy is placeholder" note. Renders nothing outside mock mode. */
export function SampleNote({ children, className = 'mt-8' }: { children: ReactNode; className?: string }) {
  if (!useSampleMode()) return null
  return <p role="note" className={`${className} rounded-2xl border border-dashed border-line bg-panel px-4 py-3 text-sm text-muted`} style={plain}>{children}</p>
}

/** Shared card (same look as the account area). An `action` wraps under the heading when there is no room. */
export function Card({ title, icon, action, children, className = '', id }: { title?: string; icon?: string; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return <div id={id} className={`min-w-0 rounded-3xl border border-line bg-paper p-4 sm:p-6 ${className}`}>{title && <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-3"><h2 className="flex min-w-0 items-center gap-3 font-editorial text-xl sm:text-2xl">{icon && <span className="grid size-9 shrink-0 place-items-center rounded-full bg-panel"><Ico n={icon} size={18} /></span>}<span className="min-w-0">{title}</span></h2>{action}</div>}{children}</div>
}
export function PageHead({ kick, title, intro }: { kick: string; title: string; intro?: string }) {
  return <header className="min-w-0"><p className={`${kicker} text-muted`}>{kick}</p><h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">{title}</h1>{intro && <p className="mt-4 max-w-xl text-muted" style={plain}>{intro}</p>}</header>
}
export const pageWrap = 'mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-9 sm:py-16'
const col1 = 'grid grid-cols-[minmax(0,1fr)]'
function FieldErr({ id, msg }: { id: string; msg?: string }) {
  return msg ? <span id={id} role="alert" className="flex items-center gap-1.5 text-xs font-medium text-danger" style={plain}><Ico n="info" size={14} />{msg}</span> : null
}

/* ---------- Newsletter band (footer sign-up; the same endpoint as the first-visit popup) ---------- */
export function Newsletter({ percent = 5 }: { percent?: number }) {
  const [email, setEmail] = useState('')
  const toast = useToast()
  const [phase, setPhase] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')
  const [already, setAlready] = useState(false)

  // Someone who already joined (from the popup, or earlier from here) sees the thank-you state instead of the form.
  useEffect(() => {
    if (readNewsletter()?.state === 'subscribed') {
      setAlready(true)
      setPhase('done')
    }
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setError('Enter a valid email address, like name@example.com.')
      return
    }
    setError('')
    setPhase('sending')
    const result = await subscribeToNewsletter(value, 'footer')
    if (!result.ok) {
      setError(result.error)
      toast.error('Could not subscribe. Please try again.')
      setPhase('idle')
      return
    }
    writeNewsletter({ state: 'subscribed', at: Date.now() })
    setAlready(Boolean(result.already))
    if (result.already) toast.info('You are already subscribed.')
    else toast.success('You are in. Check your email for your welcome offer.')
    setPhase('done')
  }

  return <section aria-labelledby="newsletter-heading" className="border-t border-line bg-panel px-5 py-16 text-center sm:py-24">
    <p className={`${kicker} text-muted`}>The Belluxe list</p>
    <h2 id="newsletter-heading" className="mx-auto mt-3 max-w-2xl font-editorial text-4xl sm:text-5xl">Stay Ahead of the <em>Culture.</em></h2>
    <p className="mx-auto mt-4 max-w-md text-muted">New collections, exclusive releases, early access and brand updates. Join today and get {percent}% off your first order.</p>
    {phase === 'done'
      ? <div role="status" className="mx-auto mt-7 grid max-w-md justify-items-center gap-3" style={plain}>
        <p className="text-base font-semibold">{already ? 'You are already on the list.' : 'You are on the list. Thank you.'}</p>
        <p className="text-sm text-muted">Check your inbox for your {percent}% code. If it is not there, look in spam or promotions.</p>
      </div>
      : <form onSubmit={submit} noValidate className="mx-auto mt-7 max-w-md">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="footer-news-email" className="sr-only">Email address</label>
          <input id="footer-news-email" type="email" inputMode="email" autoComplete="email" placeholder="Email address" value={email} onChange={e => { setEmail(e.target.value); if (error) setError('') }} aria-invalid={error ? true : undefined} aria-describedby={error ? 'footer-news-error' : undefined} className={input} />
          <SubmitButton pending={phase === 'sending'} pendingLabel="Subscribing…" className={primary}>Subscribe</SubmitButton>
        </div>
        {error && <p id="footer-news-error" role="alert" className="mt-3 text-sm font-medium text-danger" style={plain}>{error}</p>}
      </form>}
  </section>
}

/* ---------- Contact + FAQ ---------- */
export function ContactForm({ settings }: { settings: StoreSettings }) {
  const supportEmail = settings.supportEmail || CONTACT_EMAIL
  const [sent, setSent] = useState(false)
  const toast = useToast()
  const [sending, setSending] = useState(false)
  const [formError, setFormError] = useState('')
  const [v, setV] = useState({ name: '', email: '', topic: 'General enquiry', message: '' })
  const [errs, setErrs] = useState<Partial<Record<'name' | 'email' | 'message', string>>>({})
  const set = (k: keyof typeof v, val: string) => { setV(p => ({ ...p, [k]: val })); setErrs(p => ({ ...p, [k]: undefined })) }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sending) return
    const form = e.currentTarget
    const er: typeof errs = {}
    if (!v.name.trim()) er.name = 'Tell us your name.'
    if (!v.email.trim()) er.email = 'Enter your email so we can reply.'
    else if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) er.email = 'That email doesn’t look right.'
    if (!v.message.trim()) er.message = 'Write a short message.'
    else if (v.message.trim().length < 10) er.message = 'Add a few more details (at least 10 characters).'
    setErrs(er)
    const focusInvalid = () => requestAnimationFrame(() => (form.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus())
    if (Object.keys(er).length) { focusInvalid(); return }
    setSending(true)
    setFormError('')
    const r = await postJson<{ ok?: boolean }>('/api/contact', {
      name: v.name.trim(), email: v.email.trim(), subject: v.topic, message: v.message.trim(),
      website: String(new FormData(form).get('website') ?? ''), // honeypot: real visitors leave it empty
    }, { fallbackError: 'We could not send your message. Please try again in a moment.' })
    if (r.ok && r.data?.ok === true) {
      setSent(true); setSending(false)
      toast.success('Message sent. We will reply soon.')
      return
    }
    const fe: typeof errs = {}
    if (!r.ok) for (const k of ['name', 'email', 'message'] as const) { const m = r.fieldErrors?.[k]; if (typeof m === 'string' && m) fe[k] = m }
    setErrs(fe)
    if (Object.keys(fe).length) focusInvalid()
    setFormError(!r.ok ? (r.status === 429 ? 'Too many messages. Please try again in a few minutes.' : r.error) : 'We could not send your message. Please try again in a moment.')
    if (!Object.keys(fe).length) toast.error('Could not send your message. Try again or email us.')
    setSending(false)
  }
  const cls = (_k: keyof typeof errs) => inputBase
  // No phone or WhatsApp number exists in the store settings, so none is shown (add one there, then a row here).
  const info: { icon: string; t: string; d: ReactNode }[] = [
    { icon: 'mail', t: 'Email', d: <a href={`mailto:${supportEmail}`} className="underline underline-offset-4">{supportEmail}</a> },
    { icon: 'tiktok', t: 'TikTok', d: <a href={TIKTOK_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{TIKTOK_HANDLE}<span className="sr-only"> (opens in a new tab)</span></a> },
    { icon: 'clock', t: 'Response time', d: 'We reply within 2 business days.' },
  ]
  return <section className={pageWrap}>
    <PageHead kick="Client services" title="Contact" intro="Order questions, returns or general enquiries. We’re happy to help." />
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-stretch">
      <div className="flex min-w-0 flex-col gap-4 max-lg:order-2">
        {info.map(i => <Card key={i.t}><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-panel"><Ico n={i.icon} size={18} /></span><div className="min-w-0"><p className="font-editorial text-xl">{i.t}</p><p className="mt-1 break-words text-sm text-muted" style={plain}>{i.d}</p></div></div></Card>)}
        <Card title="Quick answers" icon="help" className="lg:flex-1"><ul className="grid gap-1 text-sm" style={plain}>
          {[['/faq', 'Read the FAQ'], ['/track-order', 'Track an order'], ['/shipping-returns', 'Shipping & returns'], ['/size-guide', 'Size guide']].map(([h, l]) => <li key={h}><Link href={h} className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 hover:bg-panel">{l}<Ico n="chev" size={15} className="text-muted" /></Link></li>)}
        </ul></Card>
        <SampleNote className="">Sample content. Contact details and response times will be confirmed by the Belluxe team.</SampleNote>
      </div>
      <Card className="max-lg:order-1 !p-5 sm:!p-8">
        {sent ? <div className="grid justify-items-center gap-3 py-6 text-center"><span className="grid size-14 place-items-center rounded-full bg-panel"><Ico n="check" size={26} /></span><p role="status" className="font-editorial text-2xl">Message sent. Thank you.</p><p className="max-w-sm text-sm text-muted" style={plain}>We have your message and will reply to {v.email.trim()} within 2 business days.</p><button type="button" className={pillOutline} onClick={() => { setSent(false); setV({ name: '', email: '', topic: 'General enquiry', message: '' }) }}>Write another</button></div> :
          <form onSubmit={submit} noValidate className="grid gap-4">
            <h2 className="font-editorial text-2xl">Send us a message</h2>
            {formError && <p role="alert" className="rounded-xl border border-danger/40 bg-panel px-4 py-3 text-sm font-medium text-danger" style={plain}>{formError}</p>}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><input name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
              <div className="grid min-w-0 content-start gap-1.5 text-sm font-semibold"><label htmlFor="c-name">Name</label><input id="c-name" autoComplete="name" placeholder="Your full name" value={v.name} onChange={e => set('name', e.target.value)} aria-invalid={!!errs.name || undefined} aria-describedby={errs.name ? 'c-name-e' : undefined} className={cls('name')} /><FieldErr id="c-name-e" msg={errs.name} /></div>
              <div className="grid min-w-0 content-start gap-1.5 text-sm font-semibold"><label htmlFor="c-email">Email</label><input id="c-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="name@example.com" value={v.email} onChange={e => set('email', e.target.value)} aria-invalid={!!errs.email || undefined} aria-describedby={errs.email ? 'c-email-e' : 'c-email-h'} className={cls('email')} />{errs.email ? <FieldErr id="c-email-e" msg={errs.email} /> : <span id="c-email-h" className="text-xs font-normal text-muted" style={plain}>We only use this to reply to you.</span>}</div>
            </div>
            <SelectField label="Topic" options={['General enquiry', 'Order enquiry', 'Returns enquiry']} value={v.topic} onChange={e => set('topic', e.target.value)} />
            <div className="grid content-start gap-1.5 text-sm font-semibold"><label htmlFor="c-msg">Message</label><textarea id="c-msg" rows={6} maxLength={1200} placeholder="How can we help? Include your order number if you have one." value={v.message} onChange={e => set('message', e.target.value)} aria-invalid={!!errs.message || undefined} aria-describedby={errs.message ? 'c-msg-e' : undefined} className={`${cls('message')} py-3`} /><FieldErr id="c-msg-e" msg={errs.message} /></div>
            <SubmitButton pending={sending} pendingLabel="Sending…" className={pillPrimary}>Send message</SubmitButton>
          </form>}
      </Card>
    </div>
  </section>
}

const faqCats = ['Shipping', 'Returns', 'Sizing', 'Orders', 'Payments', 'Discounts', 'Care', 'Contact'] as const
const faqs = (s: StoreSettings): [string, string, string][] => [
  ['Payments', 'What currency are prices in?', 'Prices are in Nigerian naira (₦) by default, and the naira price at checkout is final, with no hidden fees. Where we sell in your country, the country and currency selector in the header shows prices in your own currency for browsing. Online checkout is for delivery within Nigeria, paid in naira; for an order to another country we agree the final price with you by email first.'],
  ['Shipping', 'How much is shipping?', `Delivery within Lagos is ${money(s.shippingLagos)} and delivery to other states in Nigeria is ${money(s.shippingNigeria)}.${s.freeShippingThreshold > 0 ? ` It is free anywhere in Nigeria on orders of ${money(s.freeShippingThreshold)} or more, and your bag shows how close you are.` : ''}`],
  ['Shipping', 'How long does shipping take?', 'Delivery within Nigeria usually takes 2 to 5 days. Delivery to other countries depends on where you are and the courier used, and the estimated time is confirmed in your quote before you pay. See Shipping & returns for details.'],
  ['Shipping', 'Do you ship internationally?', `Yes. International orders are arranged by email rather than sold at checkout. Write to ${s.supportEmail} with your full address (country included), the pieces you want and their sizes. We reply with your total, the delivery cost, the estimated time and how to pay, and nothing is charged until you agree to the quote.`],
  ['Shipping', 'Will I pay import duties or taxes on an international order?', 'Possibly. Duties, customs fees and taxes set by your country are not included in our prices or delivery cost, and they are the buyer’s responsibility. Check your local rules if you are unsure what applies.'],
  ['Returns', 'What is your returns policy?', 'Unworn items with tags can be returned within 14 days of delivery. Archive pieces are final sale.'],
  ['Returns', 'Can I return an order that was delivered outside Nigeria?', `Yes, the same rules apply. Email ${s.supportEmail} before you send anything back so we can confirm the return address and how the return shipping is handled.`],
  ['Sizing', 'How do I choose a size?', 'See the size guide. Belluxe pieces have a relaxed, slightly oversized fit. Size down for a closer fit.'],
  ['Orders', 'Are sold-out pieces coming back?', 'Sold-out pieces stay listed so you can see them, and the Archive keeps past pieces. Use "Notify me" on a sold-out piece and we will email you when it is back.'],
  ['Orders', 'How do I track my order?', 'Sign in and open Orders in your account to follow every step, or use Track an order with your order number and email. We also email you when your order ships and when it is delivered.'],
  ['Discounts', 'Is there a discount for new customers?', `Yes. Join the newsletter and we send you a ${s.newsletterDiscountPercent}% code for your first order. Friends who sign up with your referral link earn you both a reward credit of ${money(s.referralReward)}.`],
  ['Payments', 'Which payment methods do you accept?', 'Payments at checkout are processed securely by Paystack. Depending on your bank you can pay by card, bank transfer or USSD. We never see or store your card details. For an international order, your quote tells you how to pay.'],
  ['Care', 'How do I care for my pieces?', 'Wash inside out in cold water and hang dry to protect prints.'],
  ['Contact', 'How can I contact you?', `Use the contact form or email ${s.supportEmail}. We reply within 2 business days.`],
]
export function Faq({ settings }: { settings: StoreSettings }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('All')
  const shown = faqs(settings).filter(([c, qq, a]) => (cat === 'All' || c === cat) && (!q.trim() || `${qq} ${a}`.toLowerCase().includes(q.trim().toLowerCase())))
  const chip = (on: boolean) => `inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm transition-colors ${on ? 'border-brand bg-brand text-on-brand' : 'border-line hover:bg-panel'}`
  return <section className={pageWrap}>
    <PageHead kick="Client services" title="Frequently asked questions" intro="Quick answers about orders, delivery, returns and sizing." />
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className={`${col1} gap-4`}>
        <div className="relative"><span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"><Ico n="search" size={18} /></span><input type="search" aria-label="Search questions" placeholder="Search questions" value={q} onChange={e => setQ(e.target.value)} className={`${inputBase} rounded-full pl-11`} /></div>
        <div className="relative">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" style={plain}>{['All', ...faqCats].map(c => <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={chip(cat === c)}>{c}</button>)}</div>
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -right-4 w-12 bg-gradient-to-l from-paper to-transparent sm:hidden" />
        </div>
        <Card className="!p-2 sm:!p-3">
          {shown.length === 0 ? <div className="grid justify-items-center gap-2 px-4 py-10 text-center"><span className="grid size-12 place-items-center rounded-full bg-panel text-muted"><Ico n="search" size={22} /></span><p className="font-editorial text-xl">No matches</p><p className="text-sm text-muted" style={plain}>Try another word, or ask us directly.</p><button type="button" className={pillOutline} onClick={() => { setQ(''); setCat('All') }}>Clear filters</button></div> :
            <ul className="divide-y divide-line">{shown.map(([c, qq, a]) => <li key={qq}><details className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-3 py-2 hover:bg-panel sm:px-4 [&::-webkit-details-marker]:hidden"><span className="grid min-w-0 gap-0.5 font-semibold" style={plain}>{cat === 'All' && <span className="text-[11px] font-medium uppercase tracking-[.14em] text-muted">{c}</span>}<span>{qq}</span></span><Ico n="chev" size={16} className="text-muted transition-transform group-open:rotate-90" /></summary>
              <p className="px-3 pb-4 text-sm leading-relaxed text-muted sm:px-4" style={plain}>{a}</p>
            </details></li>)}</ul>}
        </Card>
      </div>
      <div className={`${col1} gap-4 lg:sticky lg:top-24`}>
        <Card title="Still need help?" icon="mail"><p className="text-sm text-muted" style={plain}>Can’t find your answer? Send us a message and we’ll get back to you.</p><Link href="/contact" className={`${pillPrimary} mt-4 w-full`}>Contact us</Link></Card>
        <SampleNote className="">Sample content. Final answers will be confirmed by the Belluxe team.</SampleNote>
      </div>
    </div>
  </section>
}
