'use client'

// Orders: filter and search, open one to see everything about it, and move it through its statuses.
// Status changes run through the domain layer, which checks the allowed transitions, records the history,
// emails the customer (shipped, delivered, cancelled) and puts stock back on cancel or refund.
import { useMemo, useState } from 'react'
import ActionMenu from '@/components/action-menu'
import type { Fulfilment, Order, OrderStatus } from '@/lib/types'
import { fmtDate, fmtDateTime, isAbandoned, money, ORDER_STATUSES, statusLabel } from '../../_lib/shared'
import { SubmitButton } from '@/components/spinner'
import { updateOrderStatusAction, updateTrackingAction } from './actions'
import { Avatar, Badge, Block, btn, btnPrimary, btnSmall, Chips, Confirm, DataTable, Empty, Field, fieldClass, FilterSummary, Notice, nm, PageHead, Row, SearchBox, Select, Sheet, Thumb, Toolbar, useAction, useCopy, useToast, SummaryStrip } from './ui'

const PAGE = 50
type Range = 'all' | 'today' | '7d' | '30d'
type Sort = 'newest' | 'oldest' | 'high' | 'low'
const RANGES = [{ v: 'all', n: 'All time' }, { v: 'today', n: 'Today' }, { v: '7d', n: 'Last 7 days' }, { v: '30d', n: 'Last 30 days' }] as { v: Range; n: string }[]
const SORTS = [{ v: 'newest', n: 'Newest first' }, { v: 'oldest', n: 'Oldest first' }, { v: 'high', n: 'Highest total' }, { v: 'low', n: 'Lowest total' }] as { v: Sort; n: string }[]
const rangeStart = (r: Range) => { const d = new Date(); if (r === 'today') { d.setHours(0, 0, 0, 0); return d.getTime() } return r === '7d' ? Date.now() - 7 * 864e5 : r === '30d' ? Date.now() - 30 * 864e5 : 0 }
type Filter = 'all' | 'abandoned' | Exclude<OrderStatus, 'pending'>
type Way = 'any' | Fulfilment
const WAYS = [{ v: 'any', n: 'All orders' }, { v: 'delivery', n: 'Delivery only' }, { v: 'pickup', n: 'Store pickup only' }] as { v: Way; n: string }[]
const SHOWN_STATUSES = ORDER_STATUSES.filter((s): s is Exclude<OrderStatus, 'pending'> => s !== 'pending')

/** What usually comes next. Only a hint for the form: the domain layer decides what is actually allowed. */
const SUGGESTED: Record<OrderStatus, OrderStatus[]> = {
  pending: ['paid', 'cancelled'], paid: ['processing', 'cancelled', 'refunded'], processing: ['shipped', 'ready', 'cancelled', 'refunded'],
  ready: ['delivered', 'cancelled', 'refunded'], shipped: ['delivered', 'refunded'], delivered: ['refunded'], cancelled: [], refunded: [],
}
const isPickup = (o: Pick<Order, 'fulfilment'>) => o.fulfilment === 'pickup'
/** A pickup order is never shipped and a delivery order is never "ready for pickup". */
const fits = (s: OrderStatus, f?: Fulfilment) => !((s === 'ready' && f !== 'pickup') || (s === 'shipped' && f === 'pickup'))
const stepsFor = (f?: Fulfilment): OrderStatus[] => f === 'pickup' ? ['pending', 'paid', 'processing', 'ready', 'delivered'] : ['pending', 'paid', 'processing', 'shipped', 'delivered']
/** "19 Dec" for this year, "19 Dec 2025" otherwise: short enough that it never wraps in a phone card. */
const shortDate = (iso: string) => { const d = new Date(iso); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) }

export default function Orders({ orders, initialQuery, initialStatus, initialOpen }: { orders: Order[]; initialQuery?: string; initialStatus?: OrderStatus; initialOpen?: string }) {
  const copy = useCopy()
  const { run, pending } = useAction()
  const [q, setQ] = useState(initialQuery ?? '')
  // Orders still waiting for payment (the overview links to them) live under the Abandoned chip.
  const [filter, setFilter] = useState<Filter>(initialStatus === 'pending' ? 'abandoned' : initialStatus ?? 'all')
  const [openId, setOpenId] = useState<string | null>(initialOpen ?? null)
  const [limit, setLimit] = useState(PAGE)
  const [range, setRange] = useState<Range>('all')
  const [sort, setSort] = useState<Sort>('newest')
  const [way, setWay] = useState<Way>('any')
  const [busyId, setBusyId] = useState('') // the row whose quick button was just pressed, so only that button shows the spinner

  const abandoned = useMemo(() => orders.filter(isAbandoned), [orders])
  const real = orders.length - abandoned.length
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const from = rangeStart(range)
    return orders.filter(o => {
      // The default list hides orders that never became a sale, unless the admin is searching for one.
      const inFilter = filter === 'all' ? (!!needle || !isAbandoned(o)) : filter === 'abandoned' ? isAbandoned(o) : o.status === filter
      return inFilter && (way === 'any' || (way === 'pickup') === isPickup(o)) && new Date(o.createdAt).getTime() >= from && (!needle || `${o.id} ${o.email} ${o.name} ${o.paymentReference ?? ''}`.toLowerCase().includes(needle))
    }).sort((a, b) => sort === 'oldest' ? a.createdAt.localeCompare(b.createdAt) : sort === 'high' ? b.total - a.total : sort === 'low' ? a.total - b.total : b.createdAt.localeCompare(a.createdAt))
  }, [orders, filter, q, range, sort, way])
  const narrowed = filter !== 'all' || !!q.trim() || range !== 'all' || way !== 'any'
  const clearFilters = () => { setFilter('all'); setQ(''); setRange('all'); setWay('any'); setLimit(PAGE) }
  const open = openId ? orders.find(o => o.id === openId) : undefined
  const count = (s: OrderStatus) => orders.filter(o => o.status === s).length
  /** The one obvious next step. Paid orders start processing in one tap; shipping needs a carrier and tracking number, so that opens the order. */
  const quickAction = (o: Order) => (o.status === 'paid' ? { label: 'Start processing' } : o.status === 'processing' ? { label: isPickup(o) ? 'Mark ready for pickup' : 'Mark shipped' } : o.status === 'ready' ? { label: 'Mark collected' } : null)
  const doQuick = (o: Order) => {
    setBusyId(o.id)
    // Pickup steps need no carrier or tracking number, so they run in one tap. Shipping opens the order to ask for them.
    if (o.status === 'ready') { void run(() => updateOrderStatusAction(o.id, 'delivered', {}), `Order ${o.id} marked collected.`); return }
    if (o.status === 'processing' && isPickup(o)) { void run(() => updateOrderStatusAction(o.id, 'ready', {}), `Order ${o.id} is ready for pickup. The customer has been emailed.`); return }
    if (o.status === 'processing') { setOpenId(o.id); return }
    void run(() => updateOrderStatusAction(o.id, 'processing', {}), `Order ${o.id} marked processing.`)
  }

  return <>
    <PageHead title="Orders" sub="Open an order to see its items and move it from paid to shipped to delivered." />
    <SummaryStrip items={[
      { label: 'To pack', value: String(count('paid') + count('processing')), tone: count('paid') + count('processing') > 0 ? 'warn' : 'off' },
      { label: 'On the way', value: String(count('shipped') + count('ready')) },
      { label: 'Delivered', value: String(count('delivered')), tone: 'on' },
      { label: 'Sales (paid orders)', value: money(orders.filter(o => !['pending', 'cancelled', 'refunded'].includes(o.status)).reduce((n, o) => n + o.total, 0)) },
    ]} />
    {openId && !open && <div className="mb-4"><Notice tone="error">There is no order numbered {openId}. <button type="button" className="underline underline-offset-4" onClick={() => setOpenId(null)}>Dismiss</button></Notice></div>}
    <Toolbar
      tabs={<Chips label="Order status" value={filter} onChange={v => { setFilter(v); setLimit(PAGE) }}
        options={[{ v: 'all', n: 'All', count: real }, { v: 'abandoned', n: 'Unpaid', count: abandoned.length }, ...SHOWN_STATUSES.filter(s => count(s) > 0 || s === filter).map(s => ({ v: s as Filter, n: statusLabel(s), count: count(s) }))]} />}
      search={<SearchBox value={q} onChange={v => { setQ(v); setLimit(PAGE) }} label="Search by order, name or email" />}>
      <Select compact label="Date range" prefix="Date" value={range} onChange={v => { setRange(v); setLimit(PAGE) }} options={RANGES} />
      <Select compact label="Sort orders" prefix="Sort" value={sort} onChange={setSort} options={SORTS} />
      <Select compact label="Delivery or pickup" prefix="Type" value={way} onChange={v => { setWay(v); setLimit(PAGE) }} options={WAYS} />
    </Toolbar>
    <FilterSummary shown={shown.length} total={filter === 'abandoned' ? abandoned.length : real} active={narrowed} onClear={clearFilters} />
    <DataTable head={['Order', 'Customer', 'Total', 'Status', '']} minWidth={600} grow={1}
      empty={orders.length === 0 ? <Empty title="No orders yet" body="When a customer pays, the order shows up here and the stock count drops automatically." /> : filter === 'abandoned' ? <Empty title="Nothing abandoned" body="Orders still waiting for payment, or cancelled before they were paid, are listed here." /> : <Empty title="No orders match" body="Try a different status or search." />}
      rows={shown.slice(0, limit).map(o => {
        const itemCount = o.lines.reduce((n, l) => n + l.qty, 0)
        const quick = quickAction(o)
        const menu = <ActionMenu label={`Actions for order ${o.id}`} items={[
          ...(quick ? [{ label: quick.label, disabled: pending, onSelect: () => doQuick(o) }] : []),
          { label: 'View details', onSelect: () => setOpenId(o.id) },
          { label: 'Email customer', onSelect: () => window.location.assign(`mailto:${o.email}?subject=${encodeURIComponent(`Your Belluxe order ${o.id}`)}`) },
          { label: 'Copy order number', onSelect: () => { copy(o.id, 'Order number copied') } },
        ]} />
        return {
        key: o.id,
        // Phones get a dense three-line card instead of the labelled table row.
        mobile: <div className="py-2 pr-1.5 pl-4">
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => setOpenId(o.id)} className="min-w-0 py-1 text-left" style={nm}><span className="font-semibold">{o.id}</span><span className="ml-2 text-sm whitespace-nowrap text-muted">{shortDate(o.createdAt)}</span></button>
            <div className="flex shrink-0 items-center gap-0.5">{isPickup(o) && <Badge>Pickup</Badge>}<Badge>{statusLabel(o.status, o.fulfilment)}</Badge>{menu}</div>
          </div>
          <button type="button" onClick={() => setOpenId(o.id)} className="flex w-full items-baseline justify-between gap-3 pr-2.5 text-left" style={nm}><span className="min-w-0 truncate">{o.name}</span><span className="shrink-0 font-semibold" style={nm}>{money(o.total)}</span></button>
          <div className={`flex items-center justify-between gap-3 pr-2.5 ${quick ? 'mt-1 min-h-9' : 'pb-1.5'}`}><span className="text-sm text-muted" style={nm}>{itemCount} item{itemCount === 1 ? '' : 's'}</span>
            {quick && <SubmitButton type="button" className={`${btnSmall} min-h-9 shrink-0`} pending={pending && busyId === o.id} pendingLabel="Updating…" disabled={pending} onClick={() => doQuick(o)}>{quick.label}</SubmitButton>}</div>
        </div>,
        cells: [
          <div key="i" className="whitespace-nowrap"><button type="button" className="font-semibold underline-offset-4 hover:underline" onClick={() => setOpenId(o.id)}>{o.id}</button><span className="block text-xs text-muted" style={nm}>{fmtDate(o.createdAt)}</span></div>,
          <div key="c" className="flex items-center gap-3"><Avatar name={o.name} /><div className="min-w-0 flex-1"><p className="truncate font-semibold" style={nm}>{o.name}</p><p className="truncate text-muted" style={nm}>{o.email}</p></div></div>,
          <span key="t" className="whitespace-nowrap">{money(o.total)}<span className="block text-xs text-muted" style={nm}>{itemCount} item{itemCount === 1 ? '' : 's'}</span></span>,
          <span key="s" className="flex flex-wrap items-center gap-2">{isPickup(o) && <Badge>Pickup</Badge>}<Badge>{statusLabel(o.status, o.fulfilment)}</Badge>{quick && <SubmitButton type="button" className={`${btnSmall} min-h-8 whitespace-nowrap`} pending={pending && busyId === o.id} pendingLabel="Updating…" disabled={pending} onClick={() => doQuick(o)}>{quick.label}</SubmitButton>}</span>,
          menu,
        ],
      }})} />
    {filter === 'abandoned' && abandoned.length > 0 && <p className="mt-3 text-sm text-muted" style={nm}>These customers started checkout but never paid. Stock is only taken when an order is paid, and old pending orders are cancelled automatically.</p>}
    {shown.length > limit && <div className="mt-4 text-center"><button type="button" className={btn} onClick={() => setLimit(limit + PAGE)}>Show more ({shown.length - limit} left)</button></div>}
    {open && <OrderSheet order={open} onClose={() => setOpenId(null)} />}
  </>
}

/* ---------- one order ---------- */
function OrderSheet({ order, onClose }: { order: Order; onClose: () => void }) {
  const STEPS = stepsFor(order.fulfilment)
  const idx = STEPS.indexOf(order.status)
  const pickup = isPickup(order)
  const a = order.address
  const timeline = [...order.history].reverse()
  return <Sheet wide title={order.id} subtitle={`${order.name} · ${fmtDateTime(order.createdAt)}`} onClose={onClose} footer={<button type="button" className={btnPrimary} onClick={onClose}>Done</button>}>
    <div className="grid gap-5">
      <div className="flex items-center justify-between gap-3"><span className="flex flex-wrap gap-2">{pickup && <Badge>Pickup</Badge>}<Badge>{statusLabel(order.status, order.fulfilment)}</Badge></span><p className="font-editorial text-3xl">{money(order.total)}</p></div>
      {idx >= 0
        ? <ol className="flex items-center" aria-label="Order progress">{STEPS.map((s, i) => <li key={s} className="flex flex-1 items-center last:flex-none" aria-current={i === idx ? 'step' : undefined}>
          <span className={`grid size-7 place-items-center rounded-full text-xs ${i <= idx ? 'bg-brand text-on-brand' : 'border border-line text-muted'}`} title={statusLabel(s, order.fulfilment)}><span aria-hidden="true">{i < idx ? '✓' : i + 1}</span><span className="sr-only">{statusLabel(s, order.fulfilment)}{i < idx ? ' (done)' : i === idx ? ' (current)' : ''}</span></span>
          {i < STEPS.length - 1 && <span aria-hidden="true" className={`mx-1 h-0.5 flex-1 rounded-full ${i < idx ? 'bg-ink' : 'bg-line'}`} />}</li>)}</ol>
        : <p className="text-sm text-muted" style={nm}>This order is {order.status}.</p>}
      {order.status === 'pending' && <Notice>Waiting for payment. It moves to Paid by itself when the payment is confirmed.</Notice>}

      <StatusUpdate key={order.status} order={order} />

      <Block title={`Items (${order.lines.reduce((n, l) => n + l.qty, 0)})`}>
        <ul className="divide-y divide-line">{order.lines.map((l, i) => <li key={`${l.slug}-${l.color ?? ''}-${l.size ?? ''}-${i}`} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1">
          <Thumb src={l.image} /><div className="min-w-0 flex-1"><p className="truncate font-semibold" style={nm}>{l.name}</p><p className="text-muted" style={nm}>{[l.color, l.size].filter(Boolean).join(' · ') || 'One size'} · {l.qty} × {money(l.unitPrice)}</p></div>
          <span>{money(l.unitPrice * l.qty)}</span></li>)}</ul>
        <div className="mt-2 grid gap-1 border-t border-line pt-3">
          <Row k="Subtotal">{money(order.subtotal)}</Row>
          <Row k={pickup ? 'Store pickup' : 'Shipping'}>{order.shipping === 0 ? 'Free' : money(order.shipping)}</Row>
          {order.discount > 0 && <Row k={order.discountCode ? `Discount (${order.discountCode})` : 'Discount'}>−{money(order.discount)}</Row>}
          <Row k="Total"><b>{money(order.total)}</b></Row>
        </div>
      </Block>

      <div className="grid gap-5 sm:grid-cols-2">
        <Block title="Customer">
          <p style={nm}>{order.name}</p>
          <a href={`mailto:${order.email}`} className="break-all underline underline-offset-4" style={nm}>{order.email}</a>
          {a.phone && <p style={nm}>{a.phone}</p>}
          <p className="text-muted" style={nm}>{order.userId ? 'Has an account' : 'Guest checkout'}</p>
        </Block>
        {pickup
          ? <Block title="Store pickup"><p className="font-semibold" style={nm}>No delivery. The customer collects from the store.</p><p className="text-muted" style={nm}>Mark the order Ready for pickup when it is packed. The customer is emailed to come and collect it.</p></Block>
          : <Block title="Ship to"><address className="not-italic" style={nm}>{a.line1}<br />{a.line2 && <>{a.line2}<br /></>}{a.city}, {a.state}<br />{a.country}</address></Block>}
      </div>

      {(order.gift || order.customerNote) && <Block title={order.gift ? 'Gift order' : 'Customer note'}>
        {order.gift && <p className="font-semibold" style={nm}>This order is a gift. Pack it accordingly.</p>}
        {order.customerNote && <p className="whitespace-pre-wrap break-words" style={nm}>{order.customerNote}</p>}
      </Block>}

      <Block title={pickup ? 'Payment and pickup' : 'Payment and delivery'}>
        <Row k="Fulfilment">{pickup ? 'Store pickup' : 'Home delivery'}</Row>
        <Row k="Payment reference">{order.paymentReference ?? 'Not paid yet'}</Row>
        <Row k="Stock">{order.stockDeducted ? 'Deducted from inventory' : 'Not deducted yet'}</Row>
        {!pickup && <Row k="Carrier">{order.carrier ?? '—'}</Row>}
        {!pickup && <Row k="Tracking number">{order.trackingNumber ?? '—'}</Row>}
        {(order.status === 'shipped' || order.status === 'delivered') && <TrackingEdit key={`${order.trackingNumber ?? ''}|${order.carrier ?? ''}`} order={order} />}
      </Block>

      <Block title="History">
        {timeline.length === 0 ? <p className="text-muted" style={nm}>No history yet.</p> :
          <ol className="grid gap-3">{timeline.map((h, i) => <li key={`${h.status}-${h.at}-${i}`} className="flex items-start gap-3"><span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-ink" />
            <div className="min-w-0"><p className="flex flex-wrap items-center gap-2"><Badge>{statusLabel(h.status, order.fulfilment)}</Badge><span className="text-xs text-muted" style={nm}>{fmtDateTime(h.at)}</span></p>{h.note && <p className="mt-1 text-muted" style={nm}>{h.note}</p>}</div></li>)}</ol>}
      </Block>
    </div>
  </Sheet>
}

/* ---------- change status ---------- */
function StatusUpdate({ order }: { order: Order }) {
  const toast = useToast()
  const { run, pending } = useAction()
  const suggested = SUGGESTED[order.status].filter(s => fits(s, order.fulfilment))
  const others = ORDER_STATUSES.filter(s => s !== order.status && !suggested.includes(s) && fits(s, order.fulfilment))
  const [next, setNext] = useState<OrderStatus | ''>(suggested.find(s => s !== 'cancelled' && s !== 'refunded') ?? '')
  const [tracking, setTracking] = useState(order.trackingNumber ?? '')
  const [carrier, setCarrier] = useState(order.carrier ?? '')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const risky = next === 'cancelled' || next === 'refunded'

  async function apply() {
    if (!next) return
    setError('')
    const r = await run(() => updateOrderStatusAction(order.id, next, { trackingNumber: tracking, carrier, note }))
    if (!r) return
    if (r.ok) {
      toast(`Order ${order.id} marked ${statusLabel(next, order.fulfilment).toLowerCase()}.${['shipped', 'ready', 'delivered', 'cancelled'].includes(next) ? ' The customer has been emailed.' : ''}${r.notified > 0 ? ` Notified ${r.notified} customer${r.notified === 1 ? '' : 's'} waiting for restock.` : ''}`)
      setConfirm(false)
    } else {
      const msg = Object.values(r.fieldErrors ?? {})[0] ?? r.error ?? 'Could not update the order.'
      setError(msg); setConfirm(false)
      if (r.fieldErrors) toast.error(msg) // useAction only toasts errors without field errors
    }
  }

  return <section className="rounded-2xl border border-line p-4" aria-label="Update status">
    <h3 className="text-xs font-normal uppercase tracking-wider text-muted">Update status</h3>
    {suggested.length === 0
      ? <p className="mt-2 text-sm text-muted" style={nm}>This order is {order.status}. There is nothing more to do.</p>
      : <div className="mt-3 grid gap-4">
        <Field label="Move to">
          <Select label="Move to" value={next} onChange={v => setNext(v)} placeholder="Choose a status…"
            options={[...suggested.map(s => ({ v: s as OrderStatus | '', n: statusLabel(s, order.fulfilment), group: 'Next steps' })), ...others.map(s => ({ v: s as OrderStatus | '', n: statusLabel(s, order.fulfilment), group: 'Other (may not be allowed)' }))]} /></Field>
        {next === 'shipped' && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Carrier" hint="For example DHL or GIG Logistics."><input className={fieldClass} value={carrier} maxLength={60} onChange={e => setCarrier(e.target.value)} /></Field>
          <Field label="Tracking number" hint="Included in the customer’s shipped email."><input className={fieldClass} value={tracking} maxLength={80} onChange={e => setTracking(e.target.value)} /></Field></div>}
        <Field label="Note (optional)" hint="Added to the order history."><input className={fieldClass} value={note} maxLength={300} onChange={e => setNote(e.target.value)} /></Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-sm text-xs text-muted" style={nm}>Customers are emailed automatically when an order is shipped, ready for pickup, delivered or cancelled. Cancelling or refunding puts the items back in stock.</p>
          <SubmitButton type="button" className={btnPrimary} pending={pending} pendingLabel="Updating…" disabled={!next} onClick={() => (risky ? setConfirm(true) : apply())}>{next ? `Mark as ${statusLabel(next, order.fulfilment).toLowerCase()}` : 'Update status'}</SubmitButton></div>
      </div>}
    {confirm && next && <Confirm danger busy={pending} title={next === 'refunded' ? 'Refund this order?' : 'Cancel this order?'} confirmLabel={next === 'refunded' ? 'Refund order' : 'Cancel order'} onCancel={() => setConfirm(false)} onConfirm={apply}
      body={<>{order.id} for {order.name} ({money(order.total)}) will be marked {next}. {next === 'cancelled' ? 'The customer is emailed. ' : ''}The items go back into stock. This cannot be undone.</>} />}
  </section>
}

/* ---------- fix tracking details after shipping ---------- */
function TrackingEdit({ order }: { order: Order }) {
  const { run, pending } = useAction()
  const toast = useToast()
  const [carrier, setCarrier] = useState(order.carrier ?? '')
  const [tracking, setTracking] = useState(order.trackingNumber ?? '')
  const [error, setError] = useState('')
  const dirty = carrier.trim() !== (order.carrier ?? '') || tracking.trim() !== (order.trackingNumber ?? '')
  return <details className="mt-2 border-t border-line pt-3"><summary className="cursor-pointer text-sm">Edit carrier and tracking number</summary>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <Field label="Carrier"><input className={fieldClass} value={carrier} maxLength={60} onChange={e => setCarrier(e.target.value)} /></Field>
      <Field label="Tracking number"><input className={fieldClass} value={tracking} maxLength={80} onChange={e => setTracking(e.target.value)} /></Field>
    </div>
    {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
    <div className="mt-3"><SubmitButton type="button" className={btn} pending={pending} pendingLabel="Saving…" disabled={!dirty} onClick={async () => {
      setError('')
      const r = await run(() => updateTrackingAction(order.id, tracking, carrier), 'Tracking saved')
      if (r && !r.ok) {
        const msg = Object.values(r.fieldErrors ?? {})[0] ?? r.error ?? 'Could not save.'
        setError(msg)
        if (r.fieldErrors) toast.error(msg)
      }
    }}>Save tracking details</SubmitButton></div>
  </details>
}
