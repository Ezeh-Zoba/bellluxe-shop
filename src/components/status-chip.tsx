// Order status pill. Pure markup (no hooks), so it works in server and client components.
import type { OrderStatus } from '@/lib/types'

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Awaiting payment',
  paid: 'Paid',
  processing: 'Processing',
  ready: 'Ready for pickup',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
}

// Colours come from CSS variables so they stay readable in both themes (see styles.css).
const TONE: Record<OrderStatus, string> = {
  pending: 'var(--warn)',
  paid: 'var(--info)',
  processing: 'var(--info)',
  ready: 'var(--ok)',
  shipped: 'var(--info)',
  delivered: 'var(--ok)',
  cancelled: 'var(--danger)',
  refunded: 'var(--muted)',
}

export function StatusChip({ status, className = '' }: { status: OrderStatus; className?: string }) {
  const color = TONE[status] ?? 'var(--muted)'
  return <span
    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs ${className}`}
    style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}>
    <span aria-hidden="true" className="size-1.5 rounded-full" style={{ background: color }} />
    {STATUS_LABEL[status] ?? status}
  </span>
}
