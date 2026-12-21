'use client'

// Visual-only storefront pages. Nothing here talks to a backend yet:
// forms validate locally and show a clearly labelled "preview" state.
import Link from 'next/link'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { Item } from '@/lib/store-data'

const kicker = 'text-sm font-semibold uppercase tracking-[.22em]'
const button = 'inline-flex min-h-12 items-center justify-center gap-3 px-5 text-sm font-semibold uppercase tracking-[.12em] transition-colors'
const primary = `${button} bg-ink text-paper hover:bg-muted disabled:opacity-50`
const outline = `${button} border border-line text-ink hover:bg-panel`
const input = 'min-h-11 w-full border border-line bg-paper px-3 text-sm text-ink'
const cash = (n: number) => `$${n.toFixed(2)}`

export type BagLine = { slug: string; variant: number; size: string; qty: number; p: Item }

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1.5 text-sm font-semibold">{label}{children}</label>
}
function Notice({ children }: { children: ReactNode }) {
  return <p role="note" className="border border-line bg-panel px-4 py-3 text-sm text-muted">{children}</p>
}

/* ---------- Newsletter ---------- */
export function Newsletter() {
  const [done, setDone] = useState(false)
  const [email, setEmail] = useState('')
  function submit(e: FormEvent) { e.preventDefault(); if (email.includes('@')) setDone(true) }
  return <section className="border-t border-line bg-panel px-5 py-16 text-center sm:py-24">
    <p className={`${kicker} text-muted`}>The Belluxe list</p>
    <h2 className="mx-auto mt-3 max-w-2xl font-editorial text-5xl sm:text-6xl">Stay Ahead of the <em>Culture.</em></h2>
    <p className="mx-auto mt-4 max-w-md text-muted">New collections, exclusive releases, early access and brand updates.</p>
    {done ? <p role="status" className="mt-7 text-sm font-semibold">Thank you. This is a preview, so nothing has been saved yet.</p> :
      <form onSubmit={submit} className="mx-auto mt-7 flex max-w-md flex-col gap-2 sm:flex-row"><input aria-label="Email address" type="email" required placeholder="Email address" value={email} onChange={e => setEmail(e.target.value)} className={input} /><button className={primary}>Subscribe</button></form>}
  </section>
}

/* ---------- Account: sign in / sign up / forgot ---------- */
export function AccountPanel() {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in')
  const [sent, setSent] = useState(false)
  const submit = (e: FormEvent) => { e.preventDefault(); setSent(true) }
  return <section className="mx-auto w-full max-w-[1600px] px-5 py-16 sm:px-9 lg:px-14">
    <div className="grid gap-12 md:grid-cols-[1fr_1fr]">
      <div>
        <p className={`${kicker} text-muted`}>Customer account</p>
        <h1 className="mt-3 font-editorial text-5xl leading-[1.02] sm:text-6xl">{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Reset password'}</h1>
        <p className="mt-4 max-w-md text-muted">Track orders, save addresses and sizes, and keep your wishlist across devices.</p>
        <ul className="mt-8 grid gap-2 text-sm text-muted">{['Order history and tracking', 'Saved addresses and sizes', 'Wishlist and restock alerts', 'Newsletter preferences'].map(x => <li key={x}>— {x}</li>)}</ul>
        <Link href="/account/orders" className={`${outline} mt-8`}>Track an order as a guest</Link>
      </div>
      <form onSubmit={submit} className="grid content-start gap-4 border border-line p-6 sm:p-8">
        {sent ? <><p role="status" className="font-semibold">Preview only</p><Notice>Accounts aren’t connected yet. Once authentication is added, this form will {mode === 'forgot' ? 'email a reset link' : mode === 'up' ? 'create your account and send a verification email' : 'sign you in'}.</Notice><button type="button" className={outline} onClick={() => setSent(false)}>Back</button></> : <>
          {mode === 'up' && <Field label="Full name"><input required className={input} autoComplete="name" /></Field>}
          <Field label="Email"><input required type="email" className={input} autoComplete="email" /></Field>
          {mode !== 'forgot' && <Field label="Password"><input required type="password" minLength={8} className={input} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} /></Field>}
          <button className={primary}>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}</button>
          {mode !== 'forgot' && <><div className="flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
            <button type="button" disabled className={`${outline} disabled:opacity-50`}>Continue with Google (coming soon)</button>
            <button type="button" disabled className={`${outline} disabled:opacity-50`}>Continue with Apple (coming soon)</button></>}
          <div className="flex flex-wrap justify-between gap-2 text-sm underline underline-offset-4">
            {mode !== 'in' && <button type="button" onClick={() => setMode('in')}>Have an account? Sign in</button>}
            {mode !== 'up' && <button type="button" onClick={() => setMode('up')}>Create an account</button>}
            {mode === 'in' && <button type="button" onClick={() => setMode('forgot')}>Forgot password?</button>}
          </div></>}
      </form>
    </div>
  </section>
}

/* ---------- Account: orders + guest tracking ---------- */
const demoOrders = [
  { id: 'BLX-1042', date: 'Dec 14, 2026', status: 'Shipped', total: 249.98, items: 'BLX Stripe Rugby Polo, Snapback Hat' },
  { id: 'BLX-1017', date: 'Nov 29, 2026', status: 'Delivered', total: 119.99, items: 'Belluxe Studios — Edition 01' },
]
const steps = ['Pending', 'Processing', 'Paid', 'Shipped', 'Delivered']
export function OrdersPanel() {
  const [track, setTrack] = useState<{ id: string; status: string } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  return <section className="mx-auto w-full max-w-[1600px] px-5 py-16 sm:px-9 lg:px-14">
    <p className={`${kicker} text-muted`}>Customer account</p>
    <h1 className="mt-3 font-editorial text-5xl leading-[1.02] sm:text-6xl">Orders</h1>
    <div className="mt-6"><Notice>Sample orders shown for design preview. Real order history arrives with the backend.</Notice></div>
    <div className="mt-8 grid gap-10 lg:grid-cols-[1.4fr_1fr]">
      <div className="divide-y divide-line border-y border-line">
        {demoOrders.map(o => <div key={o.id} className="py-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">{o.id}</p><p className="text-sm text-muted">{o.date} · {o.items}</p></div><div className="text-right"><p>{cash(o.total)}</p><p className="text-sm text-muted">{o.status}</p></div></div>
          <button className="mt-2 text-sm underline underline-offset-4" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}>{open === o.id ? 'Hide' : 'View'} tracking</button>
          {open === o.id && <ol className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">{steps.map((s, i) => <li key={s} className={i <= steps.indexOf(o.status) ? 'font-bold' : 'text-muted'}>{i <= steps.indexOf(o.status) ? '● ' : '○ '}{s}</li>)}</ol>}
        </div>)}
      </div>
      <form className="grid content-start gap-4 border border-line p-6" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); setTrack({ id: String(f.get('order')), status: 'Processing' }) }}>
        <h2 className="font-editorial text-2xl">Track without an account</h2>
        <Field label="Order number"><input name="order" required placeholder="BLX-0000" className={input} /></Field>
        <Field label="Email"><input type="email" required className={input} /></Field>
        <button className={primary}>Track order</button>
        {track && <Notice>Preview: order {track.id} would show live status here.</Notice>}
      </form>
    </div>
  </section>
}

/* ---------- Checkout (visual flow, no payment taken) ---------- */
const stepNames = ['Contact', 'Shipping', 'Delivery', 'Payment', 'Review']
export function CheckoutFlow({ lines, subtotal }: { lines: BagLine[]; subtotal: number }) {
  const [step, setStep] = useState(0)
  const [delivery, setDelivery] = useState('standard')
  const [pay, setPay] = useState('card')
  const [code, setCode] = useState('')
  const ship = delivery === 'express' ? 25 : subtotal >= 150 || !lines.length ? 0 : 12
  const total = subtotal + ship
  if (!lines.length) return <section className="mx-auto w-full max-w-[1600px] px-5 py-16 sm:px-9 lg:px-14"><h1 className="font-editorial text-5xl">Checkout</h1><p className="mt-4 text-muted">Your bag is empty.</p><Link href="/shop" className={`${primary} mt-6`}>Explore the shop</Link></section>
  const next = (e: FormEvent) => { e.preventDefault(); setStep(s => Math.min(s + 1, 4)) }
  return <section className="mx-auto w-full max-w-[1600px] px-5 py-12 sm:px-9 sm:py-16 lg:px-14">
    <p className={`${kicker} text-muted`}>Secure checkout · Guest or signed in</p>
    <h1 className="mt-3 font-editorial text-5xl leading-[1.02] sm:text-6xl">Checkout</h1>
    <ol className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-sm">{stepNames.map((s, i) => <li key={s}><button type="button" disabled={i > step} onClick={() => setStep(i)} className={i === step ? 'font-bold underline underline-offset-4' : i < step ? '' : 'text-muted'}>{i + 1}. {s}</button></li>)}</ol>
    <div className="mt-8 grid gap-10 lg:grid-cols-[1.3fr_1fr]">
      <form onSubmit={step === 4 ? e => { e.preventDefault(); location.assign('/order-confirmation') } : next} className="grid content-start gap-4">
        {step === 0 && <><Field label="Email"><input required type="email" className={input} autoComplete="email" /></Field><label className="flex items-center gap-3 text-sm"><input type="checkbox" /> Email me news and early access</label></>}
        {step === 1 && <div className="grid gap-4 sm:grid-cols-2"><Field label="First name"><input required className={input} autoComplete="given-name" /></Field><Field label="Last name"><input required className={input} autoComplete="family-name" /></Field><div className="sm:col-span-2"><Field label="Address"><input required className={input} autoComplete="street-address" /></Field></div><Field label="City"><input required className={input} /></Field><Field label="Postal code"><input required className={input} /></Field><Field label="Country"><select className={input}><option>United States</option><option>Canada</option><option>United Kingdom</option><option>Nigeria</option></select></Field><Field label="Phone"><input type="tel" className={input} /></Field></div>}
        {step === 2 && <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-semibold">Delivery method</legend>{[['standard', 'Standard', ship === 0 && delivery === 'standard' ? 'Free' : '$12.00', 'Rates are placeholders'], ['express', 'Express', '$25.00', 'Rates are placeholders']].map(([v, n, p, d]) => <label key={v} className={`flex min-h-14 items-center justify-between gap-3 border px-4 text-sm ${delivery === v ? 'border-ink bg-panel' : 'border-line'}`}><span className="flex items-center gap-3"><input type="radio" name="d" checked={delivery === v} onChange={() => setDelivery(v)} /><span><b>{n}</b><br /><span className="text-muted">{d}</span></span></span>{p}</label>)}</fieldset>}
        {step === 3 && <><Notice>No payment provider is connected yet, so nothing is charged. Available methods will depend on the customer’s country and the store’s payment provider.</Notice><fieldset className="grid gap-2"><legend className="mb-2 text-sm font-semibold">Payment method</legend>{[['card', 'Credit or debit card'], ['paypal', 'PayPal'], ['wallet', 'Apple Pay / Google Pay'], ['transfer', 'Bank transfer (manual confirmation)']].map(([v, n]) => <label key={v} className={`flex min-h-12 items-center gap-3 border px-4 text-sm ${pay === v ? 'border-ink bg-panel' : 'border-line'}`}><input type="radio" name="p" checked={pay === v} onChange={() => setPay(v)} />{n}</label>)}</fieldset></>}
        {step === 4 && <><h2 className="font-editorial text-2xl">Review your order</h2><Notice>This is a design preview. Placing the order will not charge you or create a real order.</Notice></>}
        <div className="flex gap-3">{step > 0 && <button type="button" className={outline} onClick={() => setStep(step - 1)}>Back</button>}<button className={primary}>{step === 4 ? 'Place preview order' : 'Continue'}</button></div>
      </form>
      <aside className="h-fit border border-line p-6" aria-label="Order summary">
        <h2 className="font-editorial text-2xl">Order summary</h2>
        <ul className="mt-4 divide-y divide-line">{lines.map(l => <li key={`${l.slug}-${l.variant}-${l.size}`} className="flex justify-between gap-3 py-3 text-sm"><span>{l.p.name}<br /><span className="text-muted">{[l.p.variants[l.variant]?.color ?? l.p.reference, l.size].filter(Boolean).join(' / ')} × {l.qty}</span></span><span>{cash(l.p.price * l.qty)}</span></li>)}</ul>
        <div className="mt-3 flex gap-2"><input aria-label="Discount code" placeholder="Discount code" value={code} onChange={e => setCode(e.target.value)} className={input} /><button type="button" className={outline} disabled={!code}>Apply</button></div>
        <dl className="mt-4 grid gap-1 text-sm"><div className="flex justify-between"><dt>Subtotal</dt><dd>{cash(subtotal)}</dd></div><div className="flex justify-between"><dt>Shipping</dt><dd>{ship ? cash(ship) : 'Free'}</dd></div><div className="flex justify-between"><dt>Tax</dt><dd className="text-muted">Calculated later</dd></div><div className="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>Total</dt><dd>{cash(total)} USD</dd></div></dl>
        <p className="mt-3 text-xs text-muted">Free standard shipping over $150 (placeholder rule).</p>
      </aside>
    </div>
  </section>
}

export function OrderConfirmation() {
  return <section className="mx-auto w-full max-w-[1600px] px-5 py-16 sm:px-9 lg:px-14"><div className="max-w-xl">
    <p className={`${kicker} text-muted`}>Preview</p>
    <h1 className="mt-3 font-editorial text-5xl leading-[1.02] sm:text-6xl">Order preview complete</h1>
    <p className="mt-4 text-muted">This screen shows how your order confirmation will look. No payment was taken and no order was placed.</p>
    <div className="mt-6"><Notice>Real confirmations, emails and tracking numbers arrive once payments and the backend are connected.</Notice></div>
    <div className="mt-6 flex flex-wrap gap-3"><Link href="/account/orders" className={primary}>Track an order</Link><Link href="/shop" className={outline}>Continue shopping</Link></div>
  </div></section>
}

/* ---------- Contact + FAQ ---------- */
export function ContactForm() {
  const [sent, setSent] = useState(false)
  return <section className="mx-auto w-full max-w-[1600px] px-5 py-16 sm:px-9 lg:px-14"><div className="grid gap-12 md:grid-cols-2">
    <div><p className={`${kicker} text-muted`}>Client services</p><h1 className="mt-3 font-editorial text-5xl leading-[1.02] sm:text-6xl">Contact</h1><p className="mt-4 max-w-md text-muted">Order questions, returns or general enquiries. Support email and social links will be added by the store team.</p></div>
    <form onSubmit={e => { e.preventDefault(); setSent(true) }} className="grid gap-4 border border-line p-6 sm:p-8">
      {sent ? <><p role="status" className="font-semibold">Thanks, your message is ready to send.</p><Notice>Preview only: the form isn’t connected to email yet.</Notice></> : <>
        <Field label="Name"><input required className={input} /></Field><Field label="Email"><input required type="email" className={input} /></Field>
        <Field label="Topic"><select className={input}><option>General enquiry</option><option>Order enquiry</option><option>Returns enquiry</option></select></Field>
        <Field label="Message"><textarea required rows={5} className={input} /></Field><button className={primary}>Send message</button></>}
    </form></div></section>
}
const faqs = [
  ['What currency are prices in?', 'All prices are shown in USD.'],
  ['Are sold-out pieces coming back?', 'Past pieces live in the Archive. Restock alerts are planned.'],
  ['How do I choose a size?', 'See the size guide. Measurements are added as they are confirmed for each piece.'],
  ['Where do I find shipping and returns details?', 'On the Shipping & returns page. The final policy will be confirmed by the store.'],
]
export function Faq() {
  return <section className="mx-auto w-full max-w-[900px] px-5 py-16 sm:px-9"><p className={`${kicker} text-muted`}>Client services</p><h1 className="mt-3 font-editorial text-5xl leading-[1.02] sm:text-6xl">Frequently asked questions</h1><div className="mt-8 border-t border-line">{faqs.map(([q, a]) => <details key={q} className="border-b border-line"><summary className="flex min-h-14 items-center justify-between font-semibold">{q}</summary><p className="pb-5 text-muted">{a}</p></details>)}</div></section>
}
