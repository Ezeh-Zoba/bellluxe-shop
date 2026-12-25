'use client'

// SAMPLE CONTENT: placeholder copy and numbers so every page has a real layout.
// Replace with the store's confirmed wording, measurements and policies. The editor-facing "sample" notes are
// <SampleNote>s: they render only while the app runs with mocked services (see useSampleMode in extra-pages.tsx).
// Cards share the account-area look (rounded-3xl, icon circles, pill buttons).
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { BrandLockup } from '@/components/brand-logo'
import { money } from '@/components/money'
import type { StoreSettings } from '@/lib/types'
import { pageWidth } from '@/components/ui'
import { Card, Ico, PageHead, SampleNote, pageWrap } from './extra-pages'

const plain = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
const pill = 'font-display uppercase inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm transition-all active:scale-[.98]'
const pillPrimary = `${pill} bg-brand text-on-brand hover:opacity-85`
const pillOutline = `${pill} border border-line hover:bg-panel`
const grid = 'grid grid-cols-[minmax(0,1fr)]'

function Body({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 text-sm leading-relaxed text-muted" style={plain}>{children}</div>
}

/* ---------- Size guide ---------- */
const chart = [
  ['S', 21, 27, 8.5], ['M', 22, 28, 9], ['L', 23.5, 29, 9.5],
  ['XL', 25, 30, 10], ['XXL', 26.5, 31, 10.5],
] as const
export function SizeGuide() {
  const [unit, setUnit] = useState<'in' | 'cm'>('in')
  const fmt = (n: number) => unit === 'in' ? String(n) : String(Math.round(n * 2.54 * 2) / 2)
  return <section className={pageWrap}>
    <PageHead kick="Client services" title="Size guide" intro="Belluxe pieces are cut with a relaxed, slightly oversized fit. If you prefer a closer fit, size down." />
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Card title="Measurements" icon="ruler" action={
        <div role="group" aria-label="Units" className="inline-flex shrink-0 rounded-full border border-line p-1" style={plain}>
          {(['in', 'cm'] as const).map(u => <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className={`min-h-9 min-w-12 rounded-full px-3 text-sm transition-colors ${unit === u ? 'bg-brand text-on-brand' : 'text-muted hover:text-ink'}`}>{u === 'in' ? 'inch' : 'cm'}</button>)}
        </div>}>
        <p className="mb-3 text-xs text-muted" style={plain}>Measurements are of the garment, not the body, and may vary by up to 1 inch (2.5 cm).</p>
        {/* Four short columns fit a 390px screen without scrolling; the wrapper still scrolls on anything narrower. */}
        <div className="-mx-4 overflow-x-auto sm:-mx-6" role="region" aria-label="Size chart table" tabIndex={0}><table className="w-full border-separate border-spacing-0 text-left text-sm" style={plain}>
          <caption className="sr-only">Garment measurements in {unit === 'in' ? 'inches' : 'centimetres'}</caption>
          <thead><tr>{['Size', 'Chest', 'Length', 'Sleeve'].map((h, i) => <th key={h} scope="col" className={`whitespace-nowrap border-y border-line bg-panel px-3 py-3 text-xs font-semibold sm:px-6 sm:text-sm ${i === 0 ? 'sticky left-0 z-10 pl-4 sm:pl-6' : ''} ${i === 3 ? 'pr-4 sm:pr-6' : ''}`}>{h}{i > 0 && <span className="font-normal text-muted"> ({unit})</span>}</th>)}</tr></thead>
          <tbody>{chart.map(r => <tr key={r[0]} className="group">{r.map((c, i) => i === 0 ?
            <th key="s" scope="row" className="sticky left-0 z-10 border-b border-line bg-paper py-3 pl-4 pr-3 font-semibold group-hover:bg-panel sm:px-6">{c}</th> :
            <td key={i} className={`border-b border-line px-3 py-3 tabular-nums group-hover:bg-panel sm:px-6 ${i === 3 ? 'pr-4 sm:pr-6' : ''}`}>{fmt(c as number)}</td>)}</tr>)}</tbody>
        </table></div>
      </Card>
      <div className={`${grid} gap-4`}>
        <Card title="How to measure" icon="ruler"><Body>
          <ol className="grid gap-3">{[['Chest', 'Lay a favourite tee flat and measure straight across, 1 inch below the armpit.'], ['Length', 'Measure from the highest point of the shoulder down to the hem.'], ['Sleeve', 'Measure from the shoulder seam to the end of the sleeve.']].map(([t, d], i) => <li key={t} className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-panel text-xs text-ink">{i + 1}</span><span className="min-w-0"><b className="text-ink">{t}.</b> {d}</span></li>)}</ol>
        </Body></Card>
        <Card title="Between sizes?" icon="tag"><Body><p>Size up for an oversized, boxy fit. Size down for a closer fit. Headwear is one size and adjustable.</p></Body></Card>
      </div>
    </div>
    <SampleNote>Sample content. Final wording, measurements and policies will be confirmed by the Belluxe team.</SampleNote>
  </section>
}

/* ---------- Shipping & returns ---------- */
// The delivery table reads the live store settings (admin > Settings), so the prices here always match checkout.
function DeliveryTable({ s }: { s: StoreSettings }) {
  const rows: [zone: string, cost: string, time: string][] = [
    ['Within Lagos', money(s.shippingLagos), '2 to 5 days'],
    ['Other states in Nigeria', money(s.shippingNigeria), '2 to 5 days'],
    ['Outside Nigeria', 'Quoted by email', 'Confirmed in your quote'],
  ]
  return <>
    <ul aria-label="Delivery zones, prices and times" style={plain} className="grid divide-y divide-line rounded-2xl border border-line sm:hidden">
      {rows.map(([zone, cost, time]) => <li key={zone} className="flex items-start justify-between gap-4 px-4 py-3">
        <span className="min-w-0"><b className="block text-ink">{zone}</b><span className="mt-0.5 block text-xs">{time}</span></span>
        <span className="shrink-0 text-right font-semibold tabular-nums text-ink">{cost}</span>
      </li>)}
    </ul>
    <div className="hidden overflow-x-auto sm:block" role="region" aria-label="Delivery zones, prices and times" tabIndex={0}>
      <table className="w-full border-separate border-spacing-0 text-left text-sm" style={plain}>
        <caption className="sr-only">Delivery zones, prices and estimated times</caption>
        <thead><tr>{['Where', 'Cost', 'Usual time'].map(h => <th key={h} scope="col" style={plain} className="border-y border-line bg-panel px-3 py-2.5 text-sm font-semibold text-ink first:rounded-l-xl first:border-l last:rounded-r-xl last:border-r">{h}</th>)}</tr></thead>
        <tbody>{rows.map(([zone, cost, time]) => <tr key={zone}>
          <th scope="row" style={plain} className="border-b border-line px-3 py-3 align-top font-semibold text-ink">{zone}</th>
          <td className="border-b border-line px-3 py-3 align-top tabular-nums text-ink">{cost}</td>
          <td className="border-b border-line px-3 py-3 align-top">{time}</td>
        </tr>)}</tbody>
      </table>
    </div>    {s.freeShippingThreshold > 0 && <p className="flex items-start gap-2.5 rounded-2xl bg-panel px-4 py-3"><Ico n="truck" size={18} className="mt-0.5 text-ink" /><span><b className="text-ink">Free delivery</b> on orders of {money(s.freeShippingThreshold)} or more, anywhere in Nigeria.</span></p>}
    <p>Delivery prices above are for Nigeria and are charged in naira at checkout. Ordering from another country? See <a href="#international" className="underline underline-offset-4">International orders</a> below. Express delivery is not offered yet.</p>
  </>
}

function InternationalOrders({ s }: { s: StoreSettings }) {
  return <>
    <p>We ship outside Nigeria, and we arrange each of those orders with you by email so you know the full cost before you pay. Online checkout currently delivers within Nigeria and is paid in naira.</p>
    <ol className="grid list-decimal gap-1.5 pl-5 marker:text-muted">
      <li>Email <a href={`mailto:${s.supportEmail}`} className="underline underline-offset-4">{s.supportEmail}</a> with your full delivery address (country included), the pieces you want and their sizes.</li>
      <li>We reply with your total, the delivery cost, the estimated delivery time and how to pay. Nothing is charged until you agree to the quote.</li>
      <li>Once your payment is confirmed we prepare your order and send you tracking details when it ships.</li>
    </ol>
    <p><b className="text-ink">Prices in your currency.</b> Use the country and currency selector in the header to browse in your own currency, where we sell in your country. Those prices are for browsing: your quote is the final price.</p>
    <p><b className="text-ink">Duties and taxes.</b> Import duties, customs fees and taxes set by your country are not included in our prices or delivery cost, and they are the buyer&rsquo;s responsibility. Check your local rules if you are unsure what applies.</p>
  </>
}
const shippingSections = (s: StoreSettings) => [
  { id: 'processing', title: 'Processing', icon: 'box', body: <p>Orders are prepared within 1 to 3 business days. You will receive an email with tracking once your order ships.</p> },
  { id: 'delivery', title: 'Delivery', icon: 'truck', body: <DeliveryTable s={s} /> },
  { id: 'international', title: 'International orders', icon: 'truck', body: <InternationalOrders s={s} /> },
  { id: 'returns', title: 'Returns', icon: 'ret', body: <><p>Return unworn items with tags attached within 14 days of delivery for a refund to your original payment method.</p><p>Archive and final-sale pieces cannot be returned.</p><p>Ordered from outside Nigeria? Email us before you send anything back, so we can confirm the return address and how the return shipping is handled.</p></> },
  { id: 'exchanges', title: 'Exchanges', icon: 'ret', body: <p>Need a different size? Contact us within 14 days and we will exchange it, subject to stock.</p> },
  { id: 'damaged', title: 'Damaged or incorrect items', icon: 'shield', body: <p>Contact us within 7 days with your order number and a photo. We will make it right.</p> },
]
export function ShippingReturns({ settings }: { settings: StoreSettings }) {
  const sections = shippingSections(settings)
  return <section className={pageWrap}>
    <PageHead kick="Client services" title="Shipping & returns" intro="Everything about how your order reaches you, in Nigeria and abroad, and how to send it back." />
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
        <p className="mb-2 hidden px-3 font-display text-xs uppercase tracking-[.18em] text-muted lg:block">On this page</p>
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:gap-0.5 lg:overflow-visible lg:px-0" style={plain}>
          {sections.map(s => <li key={s.id} className="shrink-0"><a href={`#${s.id}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm hover:bg-panel lg:w-full lg:rounded-xl lg:border-transparent lg:px-3"><Ico n={s.icon} size={16} className="text-muted max-lg:hidden" />{s.title}</a></li>)}
        </ul>
      </nav>
      {/* Delivery stays a full card (it holds the table); the other sections are lighter rows on phones. */}
      <div className={`${grid} gap-4 max-sm:gap-0`}>
        {sections.map(s => <Card key={s.id} id={s.id} title={s.title} icon={s.icon} className={`scroll-mt-24 ${s.id === 'delivery' ? 'max-sm:my-3' : 'max-sm:rounded-none max-sm:border-x-0 max-sm:border-t-0 max-sm:px-0 max-sm:first:border-t'}`}><Body>{s.body}</Body></Card>)}
        <Card className="mt-4 bg-panel max-sm:mt-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="font-editorial text-xl">Need a hand?</p><p className="text-sm text-muted" style={plain}>Our team can help with orders, returns and sizing.</p></div><div className="flex flex-col gap-3 sm:flex-row"><Link href="/contact" className={`${pillPrimary} max-sm:w-full`}>Contact us</Link><Link href="/track-order" className={`${pillOutline} max-sm:w-full`}>Track an order</Link></div></div></Card>
        <SampleNote className="mt-4">Sample content. Final wording, measurements and policies will be confirmed by the Belluxe team.</SampleNote>
      </div>
    </div>
  </section>
}

/* ---------- About ---------- */
// Copy carried over from the previous Belluxe website.
const about = [
  { t: 'Global culture', body: <>Rooted in the vibrant energy and designed for the universe. We bridge the gap between local heritage and global style.</> },
  { t: 'Artistic salvation', body: <>Our designs are more than graphics; they are visual stories of society, faith, and the human experience captured on premium canvas.</> },
  { t: 'Modern society', body: <>Belluxe isn’t just a brand—it’s a collective. Join a community that values authenticity, bold expression, and the evolution of style.</> },
]
const quotes = [
  { n: 'Amara O.', q: 'Elite quality. The heavyweight fabric and the print on the Belluxe Studios tee are both incredible. 10/10.' },
  { n: 'Balogun A.', q: 'Love the ‘Culture & Society’ vibe. It feels like wearing a piece of art. Shipping was super fast!' },
  { n: 'Francis T.', q: 'The red 5-panel is a perfect fit. The embroidery is flawless and the silhouette is super clean.' },
]
export function AboutStory() {
  // Same width as the storefront hero above it (pageWidth), so the left edges line up.
  return <section className={`${pageWidth} pb-10 pt-2 sm:pb-16 sm:pt-4`}>
    <div className="grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_auto] md:gap-16">
      <div>
        <p className="font-display text-xs font-medium uppercase tracking-[.18em] text-muted">Belluxe Studios</p>
        <h2 className="mt-3 font-editorial text-3xl sm:text-5xl">Wearable art</h2>
        <div className="mt-4 grid max-w-3xl gap-3 text-base leading-relaxed text-muted" style={plain}>
          <p>Belluxe Studios views every garment as a canvas for cultural dialogue. We explore the deep connection between society and identity through high-definition graphics and provocative imagery. Each piece is crafted from premium, heavyweight cotton to ensure a refined and lasting silhouette.</p>
          <p>From Lagos to the universe, we design for those who see style as visual poetry—a commitment to artistic salvation and the preservation of culture through modern design.</p>
        </div>
        <Link href="/shop" className={`${pillPrimary} mt-6 max-sm:w-full`}>Shop Collection</Link>
      </div>
      {/* Temporary logo cut from the supplied image; swap for the SVG in components/brand-logo.tsx. */}
      <BrandLockup className="mx-auto w-44 md:w-60" />
    </div>
    <ol className="mt-10 grid grid-cols-[minmax(0,1fr)] border-y border-line sm:grid-cols-3 sm:gap-x-10">
      {about.map((a, i) => <li key={a.t} className="min-w-0 border-b border-line py-6 last:border-b-0 sm:border-b-0 sm:py-8">
        <span aria-hidden="true" className="font-editorial text-4xl leading-none text-muted/60">{String(i + 1).padStart(2, '0')}</span>
        <h3 className="mt-4 font-editorial text-2xl">{a.t}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted" style={plain}>{a.body}</p>
      </li>)}
    </ol>
    <h2 className="mt-12 font-editorial text-2xl sm:text-3xl">What our customers say</h2>
    <ul className="mt-5 grid gap-4 sm:grid-cols-3">
      {quotes.map(q => <li key={q.n} className="flex flex-col justify-between gap-4 rounded-3xl bg-panel p-6">
        <div><span role="img" aria-label="5 out of 5 stars" className="text-lg tracking-widest text-[#d1242a]">★★★★★</span><p className="mt-3 text-sm leading-relaxed" style={plain}>{q.q}</p></div>
        <p className="font-display text-xs uppercase tracking-[.18em] text-muted">{q.n}</p>
      </li>)}
    </ul>
    <div className="mt-6"><Link href="/reviews" className={pillOutline}>Read all reviews</Link></div>
  </section>
}
