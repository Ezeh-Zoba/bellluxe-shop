import type { Metadata } from 'next'
import { kicker, pageWidth, plain } from '@/components/ui'
import { getStorefrontData, noIndex } from '../_lib/data'
import Storefront from '../storefront'
import TrackOrderForm from '../track-order-form'

export const metadata: Metadata = {
  title: 'Track an order | Belluxe Studios',
  description: 'Follow your Belluxe Studios order with your order number and email.',
  robots: noIndex,
}

// A static sketch of what the lookup shows, so the page is not just a lone form on desktop. Not real data.
const PREVIEW = [
  ['Payment confirmed', 'We have your order and it is queued for packing.'],
  ['Packed and shipped', 'Your tracking details appear here once it leaves us.'],
  ['Delivered', 'We email you when it arrives.'],
] as const

export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const sp = await searchParams
  const initialOrder = typeof sp.order === 'string' ? sp.order.trim().slice(0, 40) : ''
  const data = await getStorefrontData()
  return <Storefront {...data} route="track-order">
    <section className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-9 sm:py-16">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-14">
        <div className="min-w-0">
          <p className={`${kicker} text-muted`}>Client services</p>
          <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">Track an order</h1>
          <p className="mt-4 max-w-lg text-muted" style={plain}>Enter your order number (it is in your confirmation email) and the email address you ordered with. No account needed.</p>
          <div className="mt-8 rounded-2xl border border-line p-5 sm:p-8"><TrackOrderForm initialOrder={initialOrder} /></div>
        </div>
        <aside aria-label="What you will see" className="hidden rounded-3xl bg-panel p-8 lg:block">
          <p className={`${kicker} text-muted`}>What you will see</p>
          <h2 className="mt-3 font-editorial text-3xl">Every step, in one place.</h2>
          <ol className="mt-7 grid gap-0" style={plain}>
            {PREVIEW.map(([t, d], i) => <li key={t} className="relative flex gap-4 pb-7 last:pb-0">
              {i < PREVIEW.length - 1 && <span aria-hidden="true" className="absolute left-[15px] top-8 bottom-0 w-px bg-line" />}
              <span aria-hidden="true" className={`relative grid size-8 shrink-0 place-items-center rounded-full border text-xs ${i === 0 ? 'border-brand bg-brand text-on-brand' : 'border-line bg-paper text-muted'}`}>{i + 1}</span>
              <span className="min-w-0"><b className="block text-ink">{t}</b><span className="mt-0.5 block text-sm text-muted">{d}</span></span>
            </li>)}
          </ol>
          <p className="mt-7 border-t border-line pt-5 text-sm text-muted" style={plain}>Example only. Your own order shows its real status, items and delivery details.</p>
        </aside>
      </div>
    </section>
  </Storefront>
}