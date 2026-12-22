'use client'

// SAMPLE CONTENT: placeholder copy and numbers so every page has a real layout.
// Replace with the store's confirmed wording, measurements and policies.
// Cards share the account-area look (rounded-3xl, icon circles, pill buttons).
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { money } from '@/components/money'
import type { StoreSettings } from '@/lib/types'
import { Card, Ico, PageHead, pageWrap } from './extra-pages'

const plain = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 'normal' } as const
const pill = 'font-display uppercase inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm transition-all active:scale-[.98]'
const pillPrimary = `${pill} bg-ink text-paper hover:opacity-85`
const pillOutline = `${pill} border border-line hover:bg-panel`
const grid = 'grid grid-cols-[minmax(0,1fr)]'

function Sample() {
  return <p role="note" className="mt-8 rounded-2xl border border-line bg-panel px-4 py-3 text-sm text-muted" style={plain}>Sample content. Final wording, measurements and policies will be confirmed by the Belluxe team.</p>
}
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
          {(['in', 'cm'] as const).map(u => <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className={`min-h-9 min-w-12 rounded-full px-3 text-sm transition-colors ${unit === u ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}>{u === 'in' ? 'inch' : 'cm'}</button>)}
        </div>}>
        <div className="-mx-4 overflow-x-auto sm:-mx-6" role="region" aria-label="Size chart table, scrolls horizontally" tabIndex={0}><table className="w-full min-w-[420px] border-separate border-spacing-0 text-left text-sm" style={plain}>
          <caption className="sr-only">Garment measurements in {unit === 'in' ? 'inches' : 'centimetres'}</caption>
          <thead><tr>{['Size', `Chest (${unit})`, `Length (${unit})`, `Sleeve (${unit})`].map((h, i) => <th key={h} scope="col" className={`border-y border-line bg-panel px-4 py-3 font-semibold sm:px-6 ${i === 0 ? 'sticky left-0 z-10' : ''}`}>{h}</th>)}</tr></thead>
          <tbody>{chart.map(r => <tr key={r[0]} className="group">{r.map((c, i) => i === 0 ?
            <th key="s" scope="row" className="sticky left-0 z-10 border-b border-line bg-paper px-4 py-3 font-semibold group-hover:bg-panel sm:px-6">{c}</th> :
            <td key={i} className="border-b border-line px-4 py-3 tabular-nums group-hover:bg-panel sm:px-6">{fmt(c as number)}</td>)}</tr>)}</tbody>
        </table></div>
        <p className="mt-3 text-xs text-muted" style={plain}>Measurements are of the garment, not the body, and may vary by up to 1 inch (2.5 cm). Swipe the table sideways on small screens.</p>
      </Card>
      <div className={`${grid} gap-4`}>
        <Card title="How to measure" icon="ruler"><Body>
          <ol className="grid gap-3">{[['Chest', 'Lay a favourite tee flat and measure straight across, 1 inch below the armpit.'], ['Length', 'Measure from the highest point of the shoulder down to the hem.'], ['Sleeve', 'Measure from the shoulder seam to the end of the sleeve.']].map(([t, d], i) => <li key={t} className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-panel text-xs text-ink">{i + 1}</span><span className="min-w-0"><b className="text-ink">{t}.</b> {d}</span></li>)}</ol>
        </Body></Card>
        <Card title="Between sizes?" icon="tag"><Body><p>Size up for an oversized, boxy fit. Size down for a closer fit. Headwear is one size and adjustable.</p></Body></Card>
      </div>
    </div>
    <Sample />
  </section>
}

/* ---------- Shipping & returns ---------- */
// The delivery card reads the live store settings (admin > Settings), so the prices here always match checkout.
const shippingSections = (s: StoreSettings) => [
  { id: 'processing', title: 'Processing', icon: 'box', body: <p>Orders are prepared within 1 to 3 business days. You will receive an email with tracking once your order ships.</p> },
  { id: 'delivery', title: 'Delivery', icon: 'truck', body: <>
    <p><b className="text-ink">Within Lagos:</b> {money(s.shippingLagos)}, usually 2 to 4 business days.</p>
    <p><b className="text-ink">Other states in Nigeria:</b> {money(s.shippingNigeria)}, usually 5 to 10 business days.</p>
    {s.freeShippingThreshold > 0 && <p><b className="text-ink">Free delivery</b> on orders of {money(s.freeShippingThreshold)} or more, anywhere in Nigeria.</p>}
    <p><b className="text-ink">International:</b> we do not ship abroad through checkout. Email <a href={`mailto:${s.supportEmail}`} className="underline underline-offset-4">{s.supportEmail}</a> with your address and the items you want, and we will send you a delivery quote. Any import duties or taxes are the buyer’s responsibility.</p>
    <p>Express delivery is not offered yet.</p>
  </> },
  { id: 'returns', title: 'Returns', icon: 'ret', body: <><p>Return unworn items with tags attached within 14 days of delivery for a refund to your original payment method.</p><p>Archive and final-sale pieces cannot be returned.</p></> },
  { id: 'exchanges', title: 'Exchanges', icon: 'ret', body: <p>Need a different size? Contact us within 14 days and we will exchange it, subject to stock.</p> },
  { id: 'damaged', title: 'Damaged or incorrect items', icon: 'shield', body: <p>Contact us within 7 days with your order number and a photo. We will make it right.</p> },
]
export function ShippingReturns({ settings }: { settings: StoreSettings }) {
  const sections = shippingSections(settings)
  return <section className={pageWrap}>
    <PageHead kick="Client services" title="Shipping & returns" intro="Everything about how your order reaches you, and how to send it back." />
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="On this page" className="lg:sticky lg:top-24">
        <p className="mb-2 hidden px-3 font-display text-xs uppercase tracking-[.18em] text-muted lg:block">On this page</p>
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:gap-0.5 lg:overflow-visible lg:px-0" style={plain}>
          {sections.map(s => <li key={s.id} className="shrink-0"><a href={`#${s.id}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm hover:bg-panel lg:w-full lg:rounded-xl lg:border-transparent lg:px-3"><Ico n={s.icon} size={16} className="text-muted max-lg:hidden" />{s.title}</a></li>)}
        </ul>
      </nav>
      <div className={`${grid} gap-4`}>
        {sections.map(s => <Card key={s.id} id={s.id} title={s.title} icon={s.icon} className="scroll-mt-24"><Body>{s.body}</Body></Card>)}
        <Card className="bg-panel"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="font-editorial text-xl">Need a hand?</p><p className="text-sm text-muted" style={plain}>Our team can help with orders, returns and sizing.</p></div><div className="flex flex-wrap gap-3"><Link href="/contact" className={pillPrimary}>Contact us</Link><Link href="/track-order" className={pillOutline}>Track an order</Link></div></div></Card>
        <Sample />
      </div>
    </div>
  </section>
}

/* ---------- About ---------- */
const about = [
  { t: 'The identity', icon: 'tag', body: <p>Belluxe is a contemporary streetwear studio with a sense of ceremony, built around one idea, <em>Knowledge Is Power</em>.</p> },
  { t: 'Philosophy', icon: 'spark', body: <p>Considered graphics, honest materials and silhouettes made to be lived in. Every release is a small edit, not a season of noise.</p> },
  { t: 'Mission', icon: 'shield', body: <p>To make clothing that carries meaning, and to give people something worth wearing on purpose.</p> },
  { t: 'Vision', icon: 'clock', body: <p>A studio that grows slowly and thoughtfully, one collection at a time, from Est. 2020 onward.</p> },
]
export function AboutStory() {
  return <section className={`${pageWrap} pt-2 sm:pt-4`}>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
      {about.map(a => <Card key={a.t} title={a.t} icon={a.icon}><Body>{a.body}</Body></Card>)}
    </div>
    <Sample />
  </section>
}
