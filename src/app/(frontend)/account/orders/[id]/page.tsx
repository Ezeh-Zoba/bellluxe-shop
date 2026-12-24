import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getDb } from '@/lib/services'
import { FormNotice } from '@/components/form-fields'
import { StatusChip } from '@/components/status-chip'
import { outline, plain } from '@/components/ui'
import { getStorefrontData, noIndex } from '../../../_lib/data'
import { formatStamp } from '../../../_lib/format'
import { deliveryEstimate, planReorder } from '../../../_lib/order-helpers'
import { loadAccountOrders } from '../../../_lib/orders'
import { requireCustomer } from '../../../_lib/session'
import AccountShell, { Card } from '../../../account-shell'
import { OrderExtras, OrderLines, OrderTimeline, OrderTotals, PickupPanel, statusSummary, TrackingBlock } from '../../../order-parts'
import { ReorderButton } from '../../../reorder-button'
import Storefront from '../../../storefront'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  return { title: `Order ${id}`, robots: noIndex }
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { user } = await requireCustomer(`/account/orders/${id}`)
  const db = await getDb()
  // Load the list first: it runs the abandoned-order sweep, so the order read below is already up to date.
  const { visible: all } = await loadAccountOrders(db, user.id)
  const [data, order] = await Promise.all([getStorefrontData(), db.getOrder(id)])
  // Only the owner can see an order. Anyone else (or a made-up id) gets the same 404.
  if (!order || order.userId !== user.id) notFound()

  const a = order.address
  const summary = statusSummary(order)
  const eta = deliveryEstimate(order)?.range
  const plan = order.status === 'delivered' ? planReorder(order.lines, data.products) : null
  const help = `mailto:${data.settings.supportEmail}?subject=${encodeURIComponent(`Order ${order.id}`)}`

  return <Storefront {...data} route="account">
    <AccountShell user={user} orderCount={all.length}>
      <div className="grid gap-5">
        <div>
          <Link href="/account/orders" className="inline-flex min-h-11 items-center gap-2 text-sm"><span aria-hidden="true">←</span> All orders</Link>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0"><h1 className="break-all font-editorial text-xl sm:text-4xl">{order.id}</h1><p className="mt-1 text-sm text-muted" style={plain}>Placed {formatStamp(order.createdAt)}</p></div>
            <StatusChip status={order.status} />
          </div>
          {summary && <p className="mt-3 text-base" style={{ ...plain, fontWeight: 600 }}>{summary}</p>}
        </div>

        {order.status === 'pending' && <FormNotice kind="info">We have not received payment for this order yet. If you have just paid, this page updates within a minute or two.</FormNotice>}

        {/* Where is it? Tracking first, then the step-by-step history. */}
        <PickupPanel order={order} />
        <TrackingBlock order={order} />
        <Card title="Progress" icon="orders"><div className="rounded-2xl bg-panel p-4"><OrderTimeline order={order} eta={eta} /></div></Card>

        <Card title="Items">
          <OrderLines lines={order.lines} />
          <div className="mt-4 border-t border-line pt-4"><OrderTotals order={order} /></div>
          {plan && <div className="mt-4"><ReorderButton plan={plan} className="w-full sm:w-auto" /></div>}
        </Card>

        <OrderExtras order={order} />

        <div className="grid gap-5 md:grid-cols-2">
          {order.fulfilment === 'pickup'
            ? <Card title="Store pickup" icon="addresses">
              <address className="break-words text-sm not-italic leading-relaxed" style={plain}>
                Collect from<br /><span className="whitespace-pre-line font-semibold">{a.line2?.trim() || 'Belluxe Studios (check your confirmation email for the address)'}</span><br />
                Name on order: {order.name}
                {a.phone && <><br /><span className="text-muted">{a.phone}</span></>}
              </address>
            </Card>
            : <Card title="Delivery address" icon="addresses">
            <address className="break-words text-sm not-italic leading-relaxed" style={plain}>
              {order.name}<br />
              {a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />
              {a.city}, {a.state}<br />
              {a.country}
              {a.phone && <><br /><span className="text-muted">{a.phone}</span></>}
            </address>
          </Card>}
          <Card title="Order details">
            <dl className="grid gap-2 text-sm" style={plain}>
              <div className="flex justify-between gap-4"><dt className="shrink-0 text-muted">Confirmation sent to</dt><dd className="min-w-0 break-all text-right">{order.email}</dd></div>
              {order.paymentReference && <div className="flex justify-between gap-4"><dt className="shrink-0 text-muted">Payment reference</dt><dd className="min-w-0 break-all text-right">{order.paymentReference}</dd></div>}
              <div className="flex justify-between gap-4"><dt className="shrink-0 text-muted">Last updated</dt><dd className="text-right">{formatStamp(order.updatedAt)}</dd></div>
            </dl>
          </Card>
        </div>

        <Card title="Need help with this order?">
          <p className="text-sm text-muted" style={plain}>Email {data.settings.supportEmail} and we will quote {order.id} in our reply, or use the contact form.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href={help} className={`${outline} flex-1 px-5 sm:flex-none`}>Email support</a>
            <Link href="/contact" className={`${outline} flex-1 px-5 sm:flex-none`}>Contact form</Link>
          </div>
        </Card>
      </div>
    </AccountShell>
  </Storefront>
}
