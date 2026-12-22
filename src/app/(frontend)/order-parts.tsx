// Order UI shared by /account, /account/orders, /account/orders/[id] and /order-confirmation.
// Server-safe (no hooks); the only client island is the copy button.
import Link from 'next/link'
import CopyButton from '@/components/copy-button'
import { money } from '@/components/money'
import { StatusChip } from '@/components/status-chip'
import { outline, plain } from '@/components/ui'
import type { Order, OrderLine, OrderStatus } from '@/lib/types'
import { formatDay, formatStamp } from './_lib/format'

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
      <Link href={`/shop/${l.slug}`} className="block truncate hover:underline" style={plain}>{l.name}</Link>
      <p className="text-xs text-muted" style={plain}>{[variantLabel(l), `Qty ${l.qty}`].filter(Boolean).join(' · ')}</p>
    </div>
    <span className="text-sm">{money(l.unitPrice * l.qty)}</span>
  </li>)}</ul>
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-muted">{label}</dt><dd>{value}</dd></div>
}

export function OrderTotals({ order }: { order: Pick<Order, 'subtotal' | 'shipping' | 'discount' | 'discountCode' | 'total' | 'creditUsed'> }) {
  return <dl className="grid gap-1.5 text-sm" style={plain}>
    <Row label="Subtotal" value={money(order.subtotal)} />
    <Row label="Shipping" value={order.shipping > 0 ? money(order.shipping) : 'Free'} />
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

type StepState = 'done' | 'current' | 'todo' | 'stopped'
type Step = { key: string; title: string; hint: string; at?: string; note?: string; state: StepState }

/** What the timeline needs: works for a full Order and for the guest-safe PublicOrder (history without notes). */
export type TimelineOrder = Pick<Order, 'status' | 'createdAt' | 'updatedAt'> & { history: { status: OrderStatus; at: string; note?: string }[] }

export function buildSteps(order: TimelineOrder): Step[] {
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
  const tone = state === 'done' ? 'bg-ink text-paper' : state === 'current' ? 'bg-ink text-paper ring-4 ring-ink/15' : state === 'stopped' ? 'bg-danger text-paper' : 'border border-line bg-paper text-muted'
  return <span className={`relative grid size-7 shrink-0 place-items-center rounded-full text-xs ${tone}`} style={plain}>{state === 'done' ? <Tick /> : state === 'stopped' ? <Cross /> : n}</span>
}

const weight = (s: StepState) => (s === 'current' || s === 'stopped' ? 700 : 500)

/** Vertical on phones (never overflows), horizontal from sm up. */
export function OrderTimeline({ order }: { order: TimelineOrder }) {
  const steps = buildSteps(order)
  return <>
    <ol className="sm:hidden" aria-label="Order progress">{steps.map((s, i) => <li key={s.key} aria-current={s.state === 'current' ? 'step' : undefined} className="relative flex gap-3 pb-5 last:pb-0">
      {i < steps.length - 1 && <span aria-hidden="true" className={`absolute top-7 bottom-0 left-[13px] w-0.5 ${s.state === 'done' ? 'bg-ink' : 'bg-line'}`} />}
      <Dot n={i + 1} state={s.state} />
      <div className="min-w-0 pt-0.5">
        <p className={`text-sm ${s.state === 'todo' ? 'text-muted' : ''}`} style={{ ...plain, fontWeight: weight(s.state) }}>{s.title}</p>
        <p className="text-xs text-muted" style={plain}>{s.at ? formatStamp(s.at) : s.hint}</p>
        {s.note && <p className="mt-0.5 text-xs text-muted" style={plain}>{s.note}</p>}
      </div>
    </li>)}</ol>
    <ol className="hidden sm:flex" aria-label="Order progress">{steps.map((s, i) => <li key={s.key} aria-current={s.state === 'current' ? 'step' : undefined} className={`flex min-w-0 flex-col ${i === steps.length - 1 ? 'flex-none basis-28' : 'flex-1'}`}>
      <div className="flex items-center">
        <Dot n={i + 1} state={s.state} />
        {i < steps.length - 1 && <span aria-hidden="true" className={`mx-2 h-0.5 flex-1 rounded-full ${s.state === 'done' ? 'bg-ink' : 'bg-line'}`} />}
      </div>
      <p className={`mt-2 text-sm ${s.state === 'todo' ? 'text-muted' : ''}`} style={{ ...plain, fontWeight: weight(s.state) }}>{s.title}</p>
      <p className="pr-2 text-xs text-muted" style={plain}>{s.at ? formatStamp(s.at) : ''}</p>
      {s.note && <p className="pr-2 text-xs text-muted" style={plain}>{s.note}</p>}
    </li>)}</ol>
  </>
}

export function TrackingBlock({ order }: { order: Pick<Order, 'trackingNumber' | 'carrier' | 'status'> }) {
  if (!order.trackingNumber) return null
  return <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-paper p-4">
    <div className="min-w-0 flex-1" style={plain}>
      <p className="text-xs text-muted">{order.carrier ? `Tracking with ${order.carrier}` : 'Tracking number'}</p>
      <p className="truncate text-lg tracking-wide" style={{ fontWeight: 700 }}>{order.trackingNumber}</p>
    </div>
    <CopyButton value={order.trackingNumber} label="Copy" className={`${outline} min-h-10 px-4`} ariaLabel="Copy tracking number" />
  </div>
}

/* ---------- list card ---------- */

export function OrderCard({ order }: { order: Order }) {
  const shown = order.lines.slice(0, 3)
  const more = order.lines.length - shown.length
  const href = `/account/orders/${order.id}`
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
    <footer className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3.5 sm:px-6">
      <p className="mr-auto" style={plain}><span className="text-xs text-muted">Total </span><span className="font-editorial text-xl">{money(order.total)}</span>{order.trackingNumber && <span className="ml-3 text-xs text-muted">Tracking {order.trackingNumber}</span>}</p>
      <Link href={href} className={`${outline} min-h-10 px-4`}>{isActiveStatus(order.status) ? 'Track order' : 'View order'}</Link>
    </footer>
  </article>
}
