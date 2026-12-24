import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { PAYMENT_FAILED_NOTE } from '@/lib/domain'
import { getDb, modes } from '@/lib/services'
import { StatusChip } from '@/components/status-chip'
import { kicker, outline, pageWidth, plain, primary } from '@/components/ui'
import type { Order } from '@/lib/types'
import { getStorefrontData, noIndex } from '../_lib/data'
import { currentSession } from '../_lib/session'
import { ClearBag, PaymentConfirmedToast, PendingRefresh } from '../order-confirmation-client'
import { OrderExtras, OrderLines, OrderTotals, PickupPanel } from '../order-parts'
import Storefront from '../storefront'

export const metadata: Metadata = {
  title: 'Order confirmation',
  robots: noIndex,
}

/** Guests can open their confirmation by id only for a short while after paying. */
const GUEST_WINDOW_MS = 30 * 60 * 1000

function maskEmail(email: string): string {
  const [name = '', domain] = email.split('@')
  if (!domain) return email
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(2, Math.min(6, name.length - 1)))}@${domain}`
}

function Frame({ children }: { children: ReactNode }) {
  return <section className={`${pageWidth} py-16`}>{children}</section>
}

function Simple({ eyebrow, title, body, children }: { eyebrow: string; title: string; body: string; children?: ReactNode }) {
  return <Frame><div className="max-w-xl">
    <p className={`${kicker} text-muted`}>{eyebrow}</p>
    <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">{title}</h1>
    <p className="mt-4 text-muted">{body}</p>
    <div className="mt-6 flex flex-wrap gap-3">{children}</div>
  </div></Frame>
}

function Confirmed({ order, owner }: { order: Order; owner: boolean }) {
  const pending = order.status === 'pending'
  const a = order.address
  return <Frame>
    {/* The bag is only spent once the payment is confirmed; while pending it stays, so a retry is possible. */}
    {!pending && <><ClearBag /><PaymentConfirmedToast orderId={order.id} /></>}
    <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <p className={`${kicker} text-muted`}>Order {order.id}</p>
        <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">{pending ? 'Confirming your payment' : 'Thank you. Your order is confirmed.'}</h1>
        <p className="mt-4 max-w-lg text-muted">
          {pending
            ? 'We have your order and are waiting for the payment provider to confirm it. This usually takes a few seconds, and this page updates by itself.'
            : `We have emailed a confirmation to ${owner ? order.email : maskEmail(order.email)}. ${order.fulfilment === 'pickup' ? 'We will email you again when your order is ready to collect from the store. Please wait for that email before you visit.' : 'We will email you again when your order ships and when it is delivered.'}`}
        </p>
        <div className="mt-5"><StatusChip status={order.status} /></div>
        {order.fulfilment === 'pickup' && !pending && <div className="mt-4 max-w-lg"><PickupPanel order={order} /></div>}
        {pending && <PendingRefresh />}
        {modes.mail === 'mock' && !pending &&<p className="mt-5 text-sm text-muted" style={plain}>Dev mode: mail is mocked. Read the confirmation in the <Link href="/dev/outbox" className="underline underline-offset-4">dev outbox</Link>.</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          {owner && <Link href={`/account/orders/${order.id}`} className={primary}>Track this order</Link>}
          <Link href="/shop" className={owner ? outline : primary}>Continue shopping</Link>
        </div>
        {!owner && <p className="mt-4 text-sm text-muted" style={plain}>Check on this order any time with its number and your email at <Link href={`/track-order?order=${encodeURIComponent(order.id)}`} className="underline underline-offset-4">Track an order</Link>.</p>}
      </div>

      <aside className="h-fit rounded-2xl border border-line p-6" aria-label="Order summary">
        <h2 className="font-editorial text-2xl">Order summary</h2>
        <OrderLines lines={order.lines} compact />
        <div className="mt-2 border-t border-line pt-4"><OrderTotals order={order} /></div>
        {/* A guest who only has the link sees the gift flag but not their free-text note (it can hold private details). */}
        {(order.gift || (owner && order.customerNote)) && <div className="mt-5"><OrderExtras order={order} showNote={owner} /></div>}
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="font-display text-xs uppercase tracking-[.18em] text-muted">{order.fulfilment === 'pickup' ? 'Store pickup' : 'Delivering to'}</h3>
          {order.fulfilment === 'pickup'
            ? <address className="mt-2 break-words text-sm not-italic leading-relaxed" style={plain}>Collect from<br /><span className="whitespace-pre-line font-semibold">{a.line2?.trim() || 'Belluxe Studios (the address is in your confirmation email)'}</span><br />Name on order: {order.name}</address>
            : <address className="mt-2 break-words text-sm not-italic leading-relaxed" style={plain}>
            {order.name}<br />
            {owner ? <>{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br /></> : null}
            {a.city}, {a.state}<br />
            {a.country}
          </address>}
          {!owner && order.fulfilment !== 'pickup' && <p className="mt-2 text-xs text-muted" style={plain}>For your privacy the full address is shown only when you are signed in.</p>}
        </div>
      </aside>
    </div>
  </Frame>
}

export default async function OrderConfirmationPage({ searchParams }: { searchParams: Promise<{ order?: string; payment?: string }> }) {
  const sp = await searchParams
  const id = typeof sp.order === 'string' ? sp.order.trim().slice(0, 40) : ''
  const [data, session] = await Promise.all([getStorefrontData(), currentSession()])
  const order = id ? await (await getDb()).getOrder(id) : null

  const owner = Boolean(order && session && order.userId && order.userId === session.userId)
  const fresh = order ? Date.now() - Date.parse(order.updatedAt || order.createdAt) < GUEST_WINDOW_MS : false
  // The provider said the payment failed: the order is now cancelled with the "Payment failed" note, the bag is kept,
  // and the shopper can retry with a fresh checkout.
  const paymentFailed = order?.status === 'cancelled' && order.history.some(h => h.note === PAYMENT_FAILED_NOTE)
  const closed = !paymentFailed && (order?.status === 'cancelled' || order?.status === 'refunded')

  let view: ReactNode
  if (!order) {
    view = <Simple eyebrow="Order" title="We could not find that order" body="Check the link in your confirmation email, or sign in to see your orders.">
      <Link href="/account/orders" className={primary}>Your orders</Link>
      <Link href="/track-order" className={outline}>Track an order</Link>
    </Simple>
  } else if (!owner && !fresh) {
    view = <Simple eyebrow={`Order ${order.id}`} title="Sign in to view this order" body="For your privacy, order details are shown only right after checkout or when you are signed in to the account that placed it.">
      <Link href={`/login?next=${encodeURIComponent(`/account/orders/${order.id}`)}`} className={primary}>Sign in</Link>
      <Link href={`/track-order?order=${encodeURIComponent(order.id)}`} className={outline}>Track with your email</Link>
    </Simple>
  } else if (closed) {
    view = <Simple eyebrow={`Order ${order.id}`} title={order.status === 'cancelled' ? 'This order was cancelled' : 'This order was refunded'} body="If you did not expect this, contact us and quote your order number.">
      <Link href="/contact" className={primary}>Contact us</Link>
      <Link href="/shop" className={outline}>Continue shopping</Link>
    </Simple>
  } else if (paymentFailed) {
    view = <Simple eyebrow={`Order ${order.id}`} title="Your payment did not go through" body="This order was not placed. Your bag is still saved, so you can try again whenever you are ready, or use a different card.">
      <Link href="/checkout" className={primary}>Try payment again</Link>
      <Link href="/cart" className={outline}>Back to your bag</Link>
    </Simple>
  } else {
    view = <Confirmed order={order} owner={owner} />
  }

  return <Storefront {...data} route="order-confirmation">{view}</Storefront>
}
