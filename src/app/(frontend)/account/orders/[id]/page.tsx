import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getDb } from '@/lib/services'
import { FormNotice } from '@/components/form-fields'
import { StatusChip } from '@/components/status-chip'
import { outline, plain } from '@/components/ui'
import { getStorefrontData, noIndex } from '../../../_lib/data'
import { formatStamp } from '../../../_lib/format'
import { loadAccountOrders } from '../../../_lib/orders'
import { requireCustomer } from '../../../_lib/session'
import AccountShell, { Card } from '../../../account-shell'
import { OrderLines, OrderTimeline, OrderTotals, TrackingBlock } from '../../../order-parts'
import Storefront from '../../../storefront'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  return { title: `Order ${id} | Belluxe Studios`, robots: noIndex }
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
  return <Storefront {...data} route="account">
    <AccountShell user={user} active="orders" orderCount={all.length}>
      <div className="grid gap-5">
        <div>
          <Link href="/account/orders" className="inline-flex min-h-11 items-center gap-2 text-sm">← All orders</Link>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0"><h1 className="truncate font-editorial text-3xl sm:text-4xl">{order.id}</h1><p className="mt-1 text-sm text-muted" style={plain}>Placed {formatStamp(order.createdAt)}</p></div>
            <StatusChip status={order.status} />
          </div>
        </div>

        {order.status === 'pending' && <FormNotice kind="info">We have not received payment for this order yet. If you have just paid, this page updates within a minute or two.</FormNotice>}

        <Card title="Progress" icon="orders"><div className="rounded-2xl bg-panel p-4"><OrderTimeline order={order} /></div></Card>
        <TrackingBlock order={order} />

        <Card title="Items">
          <OrderLines lines={order.lines} />
          <div className="mt-4 border-t border-line pt-4"><OrderTotals order={order} /></div>
        </Card>

        <div className="grid gap-5 md:grid-cols-2">
          <Card title="Delivery address" icon="addresses">
            <address className="break-words text-sm not-italic leading-relaxed" style={plain}>
              {order.name}<br />
              {a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />
              {a.city}, {a.state}<br />
              {a.country}
              {a.phone && <><br /><span className="text-muted">{a.phone}</span></>}
            </address>
          </Card>
          <Card title="Order details">
            <dl className="grid gap-2 text-sm" style={plain}>
              <div className="flex justify-between gap-4"><dt className="text-muted">Confirmation sent to</dt><dd className="min-w-0 truncate">{order.email}</dd></div>
              {order.paymentReference && <div className="flex justify-between gap-4"><dt className="text-muted">Payment reference</dt><dd className="min-w-0 truncate">{order.paymentReference}</dd></div>}
              <div className="flex justify-between gap-4"><dt className="text-muted">Last updated</dt><dd>{formatStamp(order.updatedAt)}</dd></div>
            </dl>
            <p className="mt-4 text-sm text-muted" style={plain}>Questions about this order? Email <a href={`mailto:${data.settings.supportEmail}?subject=${encodeURIComponent(`Order ${order.id}`)}`} className="underline underline-offset-4">{data.settings.supportEmail}</a> and quote {order.id}.</p>
            <Link href="/contact" className={`${outline} mt-3 min-h-10 px-4`}>Contact us</Link>
          </Card>
        </div>
      </div>
    </AccountShell>
  </Storefront>
}
