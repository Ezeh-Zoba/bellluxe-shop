import type { Metadata } from 'next'
import Link from 'next/link'
import { getDb } from '@/lib/services'
import { inputClass, outline, plain, primary } from '@/components/ui'
import type { Order } from '@/lib/types'
import { getStorefrontData, noIndex } from '../../_lib/data'
import { loadAccountOrders } from '../../_lib/orders'
import { requireCustomer } from '../../_lib/session'
import AccountShell, { Card, EmptyState } from '../../account-shell'
import { isActiveStatus, OrderCard } from '../../order-parts'
import Storefront from '../../storefront'

export const metadata: Metadata = {
  title: 'My orders | Belluxe Studios',
  description: 'Track and review your Belluxe Studios orders.',
  robots: noIndex,
}

// "Cancelled" also covers refunded orders; each card still shows its own status.
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'closed', label: 'Cancelled' },
] as const
type FilterKey = (typeof FILTERS)[number]['key']

const matches = (o: Order, f: FilterKey) => f === 'all' || (f === 'active' ? isActiveStatus(o.status) : f === 'delivered' ? o.status === 'delivered' : o.status === 'cancelled' || o.status === 'refunded')

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ filter?: string; abandoned?: string; q?: string }> }) {
  const { user } = await requireCustomer('/account/orders')
  const sp = await searchParams
  const filter: FilterKey = FILTERS.some(f => f.key === sp.filter) ? (sp.filter as FilterKey) : 'all'
  const showAbandoned = sp.abandoned === '1'
  const query = typeof sp.q === 'string' ? sp.q.trim().slice(0, 40) : ''
  const [data, loaded] = await Promise.all([getStorefrontData(), getDb().then(db => loadAccountOrders(db, user.id))])
  // Checkouts that were never paid are hidden by default; the toggle below keeps them visible for transparency.
  const orders = showAbandoned ? loaded.all : loaded.visible
  const href = (on: boolean, f: FilterKey) => {
    const qs = [f !== 'all' ? `filter=${f}` : '', on ? 'abandoned=1' : '', query ? `q=${encodeURIComponent(query)}` : ''].filter(Boolean).join('&')
    return `/account/orders${qs ? `?${qs}` : ''}`
  }

  const needle = query.replace(/^#/, '').toLowerCase()
  const searched = needle ? orders.filter(o => o.id.toLowerCase().includes(needle)) : orders
  const shown = searched.filter(o => matches(o, filter))

  return <Storefront {...data} route="account">
    <AccountShell user={user} orderCount={loaded.visible.length}>
      <div className="grid gap-5">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl">Orders</h1>
          <p className="mt-1 text-sm text-muted" style={plain}>Track and review everything you have ordered.</p>
        </div>

        {orders.length > 0 && <div className="grid gap-3">
          <form action="/account/orders" role="search" className="flex gap-2">
            {filter !== 'all' && <input type="hidden" name="filter" value={filter} />}
            {showAbandoned && <input type="hidden" name="abandoned" value="1" />}
            <input type="search" name="q" defaultValue={query} aria-label="Search by order number" placeholder="Search by order number" maxLength={40} className={`${inputClass} min-h-12 min-w-0 flex-1`} />
            <button type="submit" className={`${outline} px-5`}>Search</button>
          </form>
          <nav aria-label="Filter orders" className="flex flex-wrap gap-2">
            {FILTERS.map(f => {
              const count = searched.filter(o => matches(o, f.key)).length
              return <Link key={f.key} href={href(showAbandoned, f.key)} aria-current={filter === f.key ? 'page' : undefined} className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${filter === f.key ? 'border-brand bg-brand text-on-brand' : 'border-line hover:bg-panel'}`} style={plain}>
                {f.label}<span className={`rounded-full px-1.5 text-[11px] ${filter === f.key ? 'bg-paper text-ink' : 'bg-panel'}`}>{count}</span>
              </Link>
            })}
          </nav>
        </div>}

        {orders.length === 0
          ? <Card><EmptyState title="No orders yet" body="Your orders and tracking will show up here." cta={<Link href="/shop" className={`${primary} mt-2`}>Start shopping</Link>} /></Card>
          : shown.length === 0
            ? <Card>
              <p className="text-sm text-muted" style={plain}>{query ? `No orders match "${query}" in this view.` : 'No orders in this view.'}</p>
              {(query || filter !== 'all') && <Link href={`/account/orders${showAbandoned ? '?abandoned=1' : ''}`} className={`${outline} mt-3`}>Clear filters</Link>}
            </Card>
            : <div className="grid gap-4">{shown.map(o => <OrderCard key={o.id} order={o} products={data.products} />)}</div>}

        {(loaded.abandoned > 0 || showAbandoned) && <p className="text-xs text-muted" style={plain}>
          {showAbandoned
            ? <>Showing abandoned checkouts too (never paid). <Link href={href(false, filter)} className="inline-flex min-h-11 items-center underline underline-offset-4">Hide abandoned</Link></>
            : <>{loaded.abandoned} abandoned checkout{loaded.abandoned === 1 ? '' : 's'} hidden (never paid). <Link href={href(true, filter)} className="inline-flex min-h-11 items-center underline underline-offset-4">Show abandoned</Link></>}
        </p>}
      </div>
    </AccountShell>
  </Storefront>
}
