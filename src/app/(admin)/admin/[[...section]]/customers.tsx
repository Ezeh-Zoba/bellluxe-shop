'use client'

// Customers: everyone with an account, their orders and spend, referral activity and the discount or credit they hold.
// Read only: accounts are managed by the customers themselves.
import Link from 'next/link'
import { useMemo, useState } from 'react'
import ActionMenu from '@/components/action-menu'
import { fmtDate, money, statusLabel, type CustomerRow } from '../../_lib/shared'
import { Avatar, Badge, Block, btnPrimary, DataTable, Empty, nm, PageHead, Row, FilterSummary, SearchBox, Sheet, Toolbar, useCopy, SummaryStrip } from './ui'

export default function Customers({ customers, initialQuery }: { customers: CustomerRow[]; initialQuery?: string }) {
  const copy = useCopy()
  const [q, setQ] = useState(initialQuery ?? '')
  const [viewId, setViewId] = useState<string | null>(null)
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return customers.filter(c => !needle || `${c.name} ${c.email} ${c.referralCode}`.toLowerCase().includes(needle))
  }, [customers, q])
  const view = viewId ? customers.find(c => c.id === viewId) : undefined

  return <>
    <PageHead title="Customers" sub={`${customers.length} customer${customers.length === 1 ? '' : 's'} with an account, biggest spenders first.`} />
    <SummaryStrip items={[
      { label: 'Customers', value: String(customers.length) },
      { label: 'Have ordered', value: String(customers.filter(c => c.orderCount > 0).length), tone: 'on' },
      { label: 'Lifetime spend', value: money(customers.reduce((n, c) => n + c.lifetimeSpend, 0)) },
      { label: 'Friends referred', value: String(customers.reduce((n, c) => n + c.referred, 0)) },
    ]} />
    <Toolbar search={<SearchBox value={q} onChange={setQ} label="Search customers" />} />
    <FilterSummary shown={shown.length} total={customers.length} active={!!q.trim()} onClear={() => setQ('')} />
    <DataTable head={['Customer', 'Orders', 'Lifetime spend', 'Referrals', 'Offers and credit', '']} minWidth={640}
      empty={customers.length === 0 ? <Empty title="No customers yet" body="Customers appear here after they sign up or sign in with Google." /> : <Empty title="No customers match" body="Try a different name or email." />}
      rows={shown.map(c => ({
        key: c.id,
        cells: [
          <div key="n" className="flex items-center gap-3"><Avatar name={c.name} /><div className="min-w-0 flex-1"><button type="button" onClick={() => setViewId(c.id)} className="block max-w-full truncate text-left font-semibold underline-offset-4 hover:underline" style={nm}>{c.name}</button><p className="truncate text-muted" style={nm}>{c.email}</p></div></div>,
          c.orderCount > 0 ? <Link key="o" href={`/admin/orders?q=${encodeURIComponent(c.email)}`} aria-label={`${c.orderCount} orders. View orders from ${c.name}`} className="-my-1.5 -ml-2 inline-flex min-h-8 items-center rounded-full px-2 underline underline-offset-4 hover:bg-panel">{c.orderCount}<span aria-hidden="true" className="ml-1 text-muted">→</span></Link> : <span key="o" className="text-muted">0</span>,
          <span key="s" className="whitespace-nowrap">{money(c.lifetimeSpend)}</span>,
          c.referred > 0 ? <span key="r" className="whitespace-nowrap">{c.referred} invited<span className="block text-xs text-muted" style={nm}>{c.rewarded} rewarded</span></span> : <span key="r" className="text-muted">—</span>,
          <span key="o" className="flex flex-wrap items-center gap-1.5">{c.firstOrderDiscountAvailable && <Badge>First-order offer</Badge>}{c.rewardCredit > 0 ? <span className="whitespace-nowrap text-sm">{money(c.rewardCredit)} credit</span> : !c.firstOrderDiscountAvailable && <span className="text-muted">—</span>}</span>,
          <ActionMenu key="a" label={`Actions for ${c.name}`} items={[
            { label: 'View profile', onSelect: () => setViewId(c.id) },
            { label: 'View their orders', disabled: c.orderCount === 0, onSelect: () => window.location.assign(`/admin/orders?q=${encodeURIComponent(c.email)}`) },
            { label: 'Email customer', onSelect: () => window.location.assign(`mailto:${c.email}`) },
            { label: 'Copy email', onSelect: () => { copy(c.email, 'Email copied') } },
          ]} />,
        ],
      }))} />
    {view && <Sheet title={view.name} subtitle={view.email} onClose={() => setViewId(null)} footer={<button type="button" className={btnPrimary} onClick={() => setViewId(null)}>Done</button>}>
      <div className="grid gap-5">
        <div className="grid grid-cols-3 gap-3 text-center">{[['Orders', String(view.orderCount)], ['Spent', money(view.lifetimeSpend)], ['Credit', money(view.rewardCredit)]].map(([k, v]) => <div key={k} className="rounded-2xl border border-line p-3"><p className="text-xs uppercase tracking-wider text-muted">{k}</p><p className="mt-1 font-editorial text-xl sm:text-2xl">{v}</p></div>)}</div>
        <Block title="Account">
          <Row k="Signs in with"><Badge>{view.provider === 'google' ? 'Google' : 'Email'}</Badge></Row>
          <Row k="Email verified">{view.emailVerified ? 'Yes' : 'Not yet'}</Row>
          <Row k="Joined">{fmtDate(view.createdAt)}</Row>
          <Row k="Last order">{view.lastOrderAt ? fmtDate(view.lastOrderAt) : 'No orders yet'}</Row>
        </Block>
        <Block title="Discounts and referrals">
          <Row k="First-order discount">{view.firstOrderDiscountAvailable ? 'Available' : 'Used or not applicable'}</Row>
          <Row k="Referral code"><code>{view.referralCode}</code></Row>
          <Row k="Referred by">{view.referredByName ?? '—'}</Row>
          <Row k="Friends invited">{view.referred}</Row>
          <Row k="Friends who ordered">{view.rewarded}</Row>
          <Row k="Credit earned from referrals">{money(view.earned)}</Row>
          <Row k="Credit available">{money(view.rewardCredit)}</Row>
        </Block>
        <Block title={`Orders (${view.orderCount})`}>
          {view.orders.length === 0 ? <p className="text-muted" style={nm}>No orders yet.</p> :
            <ul className="divide-y divide-line">{view.orders.map(o => <li key={o.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"><Link href={`/admin/orders?open=${encodeURIComponent(o.id)}`} className="font-semibold underline-offset-4 hover:underline">{o.id}</Link><span className="text-muted" style={nm}>{fmtDate(o.createdAt)}</span><span className="ml-auto">{money(o.total)}</span><Badge>{statusLabel(o.status)}</Badge></li>)}</ul>}
        </Block>
        <Block title={`Saved addresses (${view.addresses.length})`}>
          {view.addresses.length === 0 ? <p className="text-muted" style={nm}>None saved.</p> :
            <ul className="grid gap-3">{view.addresses.map((a, i) => <li key={i}><address className="not-italic" style={nm}>{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state}, {a.country}{a.phone ? <><br />{a.phone}</> : null}</address></li>)}</ul>}
        </Block>
      </div>
    </Sheet>}
  </>
}
