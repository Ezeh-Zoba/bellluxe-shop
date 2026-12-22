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

export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const sp = await searchParams
  const initialOrder = typeof sp.order === 'string' ? sp.order.trim().slice(0, 40) : ''
  const data = await getStorefrontData()
  return <Storefront {...data} route="track-order">
    <section className={`${pageWidth} py-12 sm:py-16`}>
      <div className="mx-auto max-w-2xl">
        <p className={`${kicker} text-muted`}>Client services</p>
        <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">Track an order</h1>
        <p className="mt-4 max-w-lg text-muted" style={plain}>Enter your order number (it is in your confirmation email) and the email address you ordered with. No account needed.</p>
        <div className="mt-8 rounded-2xl border border-line p-6 sm:p-8"><TrackOrderForm initialOrder={initialOrder} /></div>
      </div>
    </section>
  </Storefront>
}
