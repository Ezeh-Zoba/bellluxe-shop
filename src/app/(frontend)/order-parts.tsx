// Order UI shared by /account, /account/orders, /account/orders/[id] and /order-confirmation.
// Server-safe (no hooks); the only client island is the copy button.
import Link from 'next/link'
import CopyField from '@/components/copy-field'
import { money } from '@/components/money'
import { FormNotice } from '@/components/form-fields'
import { StatusChip } from '@/components/status-chip'
import { outline, plain, primary } from '@/components/ui'
import type { Fulfilment, Order, OrderLine, OrderStatus, Product } from '@/lib/types'
import { formatDay, formatStamp } from './_lib/format'
import { deliveryEstimate, formatShort, planReorder, statusAt } from './_lib/order-helpers'
import { ReorderButton } from './reorder-button'

const variantLabel = (l: OrderLine) => [l.color, l.size].filter(Boolean).join(' / ')
export const isActiveStatus = (s: OrderStatus) => s !== 'delivered' && s !== 'cancelled' && s !== 'refunded'

export function LineThumb({ line, size = 56 }: { line: OrderLine; size?: number }) {
  return <span className="cutout relative block shrink-0 overflow-hidden rounded-xl bg-[#eeece6]" style={{ width: size, height: size }}>
    {line.image
      ? <img src={line.image} alt="" loading="lazy" decoding="async" className="size-full object-contain" />
      : <span aria-hidden="true" className="grid size-full place-items-center font-display text-lg text-[#342f27]">{line.name.slice(0, 1)}</span>}
  </span>
}

export function OrderLines({ lines, compact }: { lines: OrderLine[]; compact?: boolean }) {
  return <ul className="divide-y divide-line">{lines.map((l, i) => <li key={`${l.slug}-${l.color ?? ''}-${l.size ?? ''}-${i}`} className="flex items-center gap-3 py-3.5">
    <LineThumb line={l} size={compact ? 48 : 60} />
    <div className="min-w-0 flex-1">
      <Link href={`/shop/${l.slug}`} className="line-clamp-2 break-words text-sm leading-snug hover:underline" style={plain}>{l.name}</Link>
      <p className="mt-0.5 text-xs text-muted" style={plain}>{[variantLabel(l), `Qty ${l.qty}`].filter(Boolean).join(' · ')}</p>
    </div>
    <span className="shrink-0 text-sm">{money(l.unitPrice * l.qty)}</span>
  </li>)}</ul>
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-muted">{label}</dt><dd>{value}</dd></div>
}

export function OrderTotals({ order }: { order: Pick<Order, 'subtotal' | 'shipping' | 'discount' | 'discountCode' | 'total' | 'creditUsed' | 'fulfilment'> }) {
  return <dl className="grid gap-1.5 text-sm" style={plain}>
    <Row label="Subtotal" value={money(order.subtotal)} />
    <Row label={order.fulfilment === 'pickup' ? 'Store pickup' : 'Shipping'} value={order.shipping > 0 ? money(order.shipping) : 'Free'} />
    {order.discount > 0 && <Row label={`Discount${order.discountCode ? ` (${order.discountCode})` : ''}`} value={`-${money(order.discount)}`} />}
    {(order.creditUsed ?? 0) > 0 && <Row label="Referral credit" value={`-${money(order.creditUsed ?? 0)}`} />}
    <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line pt-2"><dt className="font-display uppercase">Total</dt><dd className="font-editorial text-xl">{money(order.total)}</dd></div>
  </dl>
}

/* ---------- status timeline (built from order.history) ---------- */

const FLOW: { status: OrderStatus; title: string; hint: string }[] = [
  { status: 'pending', title: 'Order placed', hint: 'We received your order.' },
  { status: 'paid', title: 'Payment confirmed', hint: 'Your payment went through.' },
  { status: 'processing', title: 'Preparing your order', hint: 'We are packing your items.' },
  { status: 'shipped', title: 'Shipped', hint: 'On its way to you.' },
  { status: 'delivered', title: 'Delivered', hint: 'Arrives at your door.' },
]
// Store pickup swaps the courier steps for "ready" and "collected". Same statuses underneath, so history and emails line up.
const PICKUP_FLOW: typeof FLOW = [
  { status: 'pending', title: 'Order placed', hint: 'We received your order.' },
  { status: 'paid', title: 'Payment confirmed', hint: 'Your payment went through.' },
  { status: 'processing', title: 'Preparing your order', hint: 'We are packing your items.' },
  { status: 'ready', title: 'Ready for pickup', hint: 'We will email you when it is ready.' },
  { status: 'delivered', title: 'Collected', hint: 'You collected it from the store.' },
]
const flowFor = (f?: Fulfilment) => (f === 'pickup' ? PICKUP_FLOW : FLOW)

type StepState = 'done' | 'current' | 'todo' | 'stopped'
type Step = { key: string; title: string; hint: string; at?: string; note?: string; state: StepState }

/** What the timeline needs: works for a full Order and for the guest-safe PublicOrder (history without notes). */
export type TimelineOrder = Pick<Order, 'status' | 'createdAt' | 'updatedAt'> & { fulfilment?: Fulfilment } & { history: { status: OrderStatus; at: string; note?: string }[] }

export function buildSteps(order: TimelineOrder): Step[] {
  const FLOW = flowFor(order.fulfilment)
  const at = new Map<OrderStatus, string>()
  const notes = new Map<OrderStatus, string>()
  for (const h of order.history ?? []) {
    at.set(h.status, h.at)
    if (h.note) notes.set(h.status, h.note)
  }
  if (!at.has('pending')) at.set('pending', order.createdAt)

  const stopped = order.status === 'cancelled' || order.status === 'refunded'
  if (stopped) {
    const last = FLOW.reduce((n, s, i) => (at.has(s.status) ? i : n), 0)
    const reached: Step[] = FLOW.slice(0, last + 1).map(s => ({ key: s.status, title: s.title, hint: s.hint, at: at.get(s.status), note: notes.get(s.status), state: 'done' }))
    reached.push({
      key: order.status,
      title: order.status === 'cancelled' ? 'Cancelled' : 'Refunded',
      hint: order.status === 'cancelled' ? 'This order was cancelled.' : 'Your payment was refunded.',
      at: at.get(order.status) ?? order.updatedAt,
      note: notes.get(order.status),
      state: 'stopped',
    })
    return reached
  }

  const found = FLOW.findIndex(s => s.status === order.status)
  const current = found >= 0 ? found : FLOW.reduce((n, s, i) => (at.has(s.status) ? i : n), 0)
  return FLOW.map((s, i): Step => ({
    key: s.status,
    title: s.title,
    hint: s.hint,
    at: at.get(s.status),
    note: notes.get(s.status),
    state: i < current || (i === current && order.status === 'delivered') ? 'done' : i === current ? 'current' : 'todo',
  }))
}

function Tick() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
}
function Cross() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
}

function Dot({ n, state }: { n: number; state: StepState }) {
  const tone = state === 'done' ? 'bg-brand text-on-brand'
    : state === 'current' ? 'bg-info text-paper ring-4 ring-info/25'
    : state === 'stopped' ? 'bg-danger text-paper'
    : 'border-2 border-dashed border-line bg-paper text-muted'
  return <span className={`relative grid size-7 shrink-0 place-items-center rounded-full text-xs ${tone}`} style={plain}>{state === 'done' ? <Tick /> : state === 'stopped' ? <Cross /> : n}</span>
}

const weight = (s: StepState) => (s === 'current' || s === 'stopped' ? 700 : 500)

/** Small "Now" tag so the current step is obvious even without colour. */
function NowTag() {
  return <span className="ml-2 rounded-full bg-info/15 px-2 py-0.5 align-middle text-[10px] text-info" style={{ ...plain, fontWeight: 700 }}>Now</span>
}

/** The date shown under a step: when it happened, or for a delivery that is still ahead, the expected window. */
const whenLabel = (s: Step, eta?: string) => (s.at ? formatStamp(s.at) : s.key === 'delivered' && eta ? `Expected ${eta}` : '')

/** Vertical on phones (never overflows), horizontal from sm up. `eta` (e.g. "18 to 22 Dec") fills in the Delivered step while it is still ahead. */
export function OrderTimeline({ order, eta }: { order: TimelineOrder; eta?: string }) {
  const steps = buildSteps(order)
  return <>
    <ol className="sm:hidden" aria-label="Order progress">{steps.map((s, i) => <li key={s.key} aria-current={s.state === 'current' ? 'step' : undefined} className="relative flex gap-3 pb-5 last:pb-0">
      {i < steps.length - 1 && <span aria-hidden="true" className={`absolute top-7 bottom-0 left-[13px] ${s.state === 'done' ? 'w-0.5 bg-ink' : 'w-0 border-l-2 border-dashed border-line'}`} />}
      <Dot n={i + 1} state={s.state} />
      <div className="min-w-0 pt-0.5">
        <p className={`text-sm ${s.state === 'todo' ? 'text-muted' : ''}`} style={{ ...plain, fontWeight: weight(s.state) }}>{s.title}{s.state === 'current' && <NowTag />}</p>
        <p className="text-xs text-muted" style={plain}>{whenLabel(s, eta) || s.hint}</p>
        {s.note && <p className="mt-0.5 text-xs text-muted" style={plain}>{s.note}</p>}
      </div>
    </li>)}</ol>
    <ol className="hidden sm:flex" aria-label="Order progress">{steps.map((s, i) => <li key={s.key} aria-current={s.state === 'current' ? 'step' : undefined} className={`flex min-w-0 flex-col ${i === steps.length - 1 ? 'flex-none basis-28' : 'flex-1'}`}>
      <div className="flex items-center">
        <Dot n={i + 1} state={s.state} />
        {i < steps.length - 1 && <span aria-hidden="true" className={`mx-2 flex-1 ${s.state === 'done' ? 'h-0.5 rounded-full bg-ink' : 'h-0 border-t-2 border-dashed border-line'}`} />}
      </div>
      <p className={`mt-2 text-sm ${s.state === 'todo' ? 'text-muted' : ''}`} style={{ ...plain, fontWeight: weight(s.state) }}>{s.title}{s.state === 'current' && <NowTag />}</p>
      <p className="pr-2 text-xs text-muted" style={plain}>{whenLabel(s, eta)}</p>
      {s.note && <p className="pr-2 text-xs text-muted" style={plain}>{s.note}</p>}
    </li>)}</ol>
  </>
}

/** Five segments plus the current step's name: the whole timeline in two lines, for cards and summaries. */
export function OrderProgress({ order }: { order: TimelineOrder }) {
  const steps = buildSteps(order)
  const here = steps.findIndex(s => s.state === 'current' || s.state === 'stopped')
  const last = here >= 0 ? steps[here] : steps[steps.length - 1]
  const label = last.state === 'stopped' ? last.title : here >= 0 ? `${last.title} · step ${here + 1} of ${steps.length}` : last.title
  return <div>
    <div role="img" aria-label={label} className="flex gap-1.5">
      {steps.map(s => <span key={s.key} className={`h-1.5 flex-1 rounded-full ${s.state === 'done' ? 'bg-ink' : s.state === 'current' ? 'bg-info' : s.state === 'stopped' ? 'bg-danger' : 'bg-line'}`} />)}
    </div>
    <p className="mt-2 text-sm" style={{ ...plain, fontWeight: 600 }}>{label}</p>
  </div>
}

/** One line that answers "where is my order?": "Shipped 16 Dec · expected 18 to 22 Dec". */
export function statusSummary(order: Pick<Order, 'status' | 'address' | 'history' | 'updatedAt' | 'createdAt' | 'fulfilment'>): string {
  const day = formatShort(statusAt(order, order.status) ?? (order.status === 'pending' ? order.createdAt : order.updatedAt))
  const on = day ? ` ${day}` : ''
  switch (order.status) {
    case 'pending': return 'Waiting for payment confirmation'
    case 'paid': return `Paid${on} · we will start preparing it shortly`
    case 'processing': return `Being prepared${day ? ` since ${day}` : ''}`
    case 'shipped': { const eta = deliveryEstimate(order); return `Shipped${on}${eta ? ` · expected ${eta.range}` : ''}` }
    case 'ready': return `Ready for collection${on} · we have emailed you`
    case 'delivered': return `${order.fulfilment === 'pickup' ? 'Collected' : 'Delivered'}${on}`
    case 'cancelled': return `Cancelled${on}`
    case 'refunded': return `Refunded${on}`
    default: return ''
  }
}

/** Store pickup guidance: what to do now, and a clear "ready" banner once the store has packed the order. */
export function PickupPanel({ order }: { order: Pick<Order, 'status' | 'address' | 'fulfilment'> }) {
  if (order.fulfilment !== 'pickup' || order.status === 'delivered' || order.status === 'cancelled' || order.status === 'refunded') return null
  const where = order.address.line2?.trim()
  if (order.status === 'ready') return <div role="status" className="rounded-3xl border border-ok/40 bg-ok/10 p-4 sm:p-5" style={plain}>
    <p className="font-editorial text-xl text-ok">Your order is ready for collection</p>
    <p className="mt-1 text-sm">{where ? <>Collect it from <span className="whitespace-pre-line font-semibold">{where}</span>. </> : 'Check your email for the pickup address. '}Please bring your order number.</p>
  </div>
  if (order.status === 'pending') return null
  return <FormNotice kind="info">Store pickup. We will email you when your order is ready. Please wait for that email before visiting the store.</FormNotice>
}

/** The gift flag and note the customer added in the bag, shown back to them. `showNote={false}` hides the free text where the viewer is not verified. */
export function OrderExtras({ order, showNote = true }: { order: Pick<Order, 'gift' | 'customerNote'>; showNote?: boolean }) {
  const note = showNote ? order.customerNote?.trim() : ''
  if (!order.gift && !note) return null
  return <div className="rounded-3xl border border-line bg-paper p-4 sm:p-5" style={plain}>
    <p className="text-xs text-muted">{order.gift ? 'Gift order' : 'Your order note'}</p>
    {order.gift && <p className="mt-1 text-sm">This order is marked as a gift.</p>}
    {note && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{order.gift && <span className="text-muted">Your note: </span>}{note}</p>}
  </div>
}

export function TrackingBlock({ order }: { order: Pick<Order, 'trackingNumber' | 'carrier' | 'status'> }) {
  if (!order.trackingNumber) return null
  // No carrier tracking links are known to the app, so the number is copyable and the customer pastes it into the carrier's site.
  return <CopyField value={order.trackingNumber} label={order.carrier ? `Tracking with ${order.carrier}` : 'Tracking number'} ariaLabel="Copy tracking number" />
}

/* ---------- list card ---------- */

export function OrderCard({ order, products }: { order: Order; products?: Product[] }) {
  const shown = order.lines.slice(0, 3)
  const more = order.lines.length - shown.length
  const href = `/account/orders/${order.id}`
  const active = isActiveStatus(order.status)
  const plan = order.status === 'delivered' && products ? planReorder(order.lines, products) : null
  return <article className="min-w-0 overflow-hidden rounded-3xl border border-line bg-paper">
    <header className="flex items-center justify-between gap-3 border-b border-line bg-panel/50 px-4 py-3 sm:px-6">
      <div className="min-w-0">
        <Link href={href} className="block truncate font-display uppercase hover:underline">{order.id}</Link>
        <p className="text-xs text-muted" style={plain}>Placed {formatDay(order.createdAt)}</p>
      </div>
      <StatusChip status={order.status} />
    </header>
    <div className="px-4 sm:px-6">
      <OrderLines lines={shown} compact />
      {more > 0 && <p className="pb-3 text-sm text-muted" style={plain}>+ {more} more item{more === 1 ? '' : 's'}</p>}
    </div>
    <footer className="grid gap-3 border-t border-line px-4 py-4 sm:px-6">
      <div className="flex items-baseline justify-between gap-3" style={plain}>
        <span className="text-xs text-muted">Total</span>
        <span className="font-editorial text-2xl">{money(order.total)}</span>
      </div>
      {order.status === 'ready' && order.fulfilment === 'pickup' && <p className="text-sm text-ok" style={{ ...plain, fontWeight: 600 }}>Ready for collection</p>}
      {order.trackingNumber && <p className="break-all text-xs text-muted" style={plain}>Tracking {order.trackingNumber}</p>}
      <div className="flex flex-wrap items-start gap-2 sm:justify-end">
        <Link href={href} className={`${active ? primary : outline} flex-1 whitespace-nowrap px-3 min-[380px]:px-5 sm:flex-none`}>{active ? 'Track order' : 'View order'}</Link>
        {plan && <ReorderButton plan={plan} className="whitespace-nowrap px-3 min-[380px]:px-5" />}
      </div>
    </footer>
  </article>
}
