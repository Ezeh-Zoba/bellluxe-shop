'use client'

// Newsletter subscribers: search, export to CSV, add by hand, and unsubscribe or resubscribe.
import { useMemo, useState } from 'react'
import ActionMenu from '@/components/action-menu'
import { downloadCsv, fmtDate, fmtDateTime, type SubscriberRow } from '../../_lib/shared'
import { addSubscriberAction, setSubscriberStatusAction } from './marketing-actions'
import { Badge, btn, btnPrimary, Chips, DataTable, Empty, Field, fieldClass, FilterSummary, Notice, nm, SearchBox, Sheet, Toolbar, useAction, useToast } from './ui'

const SOURCE: Record<string, string> = { popup: 'Popup', footer: 'Footer', checkout: 'Checkout', admin: 'Manual' }
type Filter = 'all' | 'active' | 'unsubscribed'

export default function Subscribers({ subscribers }: { subscribers: SubscriberRow[] }) {
  const toast = useToast()
  const { run } = useAction()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [adding, setAdding] = useState(false)
  const active = subscribers.filter(s => !s.unsubscribed).length
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return subscribers.filter(s => (filter === 'all' || (filter === 'active' ? !s.unsubscribed : s.unsubscribed)) && (!needle || `${s.email} ${s.discountCode ?? ''}`.toLowerCase().includes(needle)))
  }, [subscribers, filter, q])

  function exportCsv() {
    downloadCsv(`belluxe-subscribers-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Email', 'Status', 'Source', 'Discount code', 'Code used', 'Subscribed at'],
      ...shown.map(s => [s.email, s.unsubscribed ? 'Unsubscribed' : 'Subscribed', SOURCE[s.source] ?? s.source, s.discountCode ?? '', s.discountCode ? (s.codeRedeemed ? 'Yes' : 'No') : '', fmtDateTime(s.subscribedAt)]),
    ])
    toast(`Exported ${shown.length} subscriber${shown.length === 1 ? '' : 's'}`)
  }

  return <>
    <Toolbar
      tabs={<Chips label="Filter subscribers" value={filter} onChange={setFilter} options={[{ v: 'all', n: 'All', count: subscribers.length }, { v: 'active', n: 'Subscribed', count: active }, { v: 'unsubscribed', n: 'Unsubscribed', count: subscribers.length - active }]} />}
      search={<SearchBox value={q} onChange={setQ} label="Search subscribers" />}
      actions={<><button type="button" className={btn} disabled={shown.length === 0} onClick={exportCsv}>Export CSV</button>
        <button type="button" className={btnPrimary} onClick={() => setAdding(true)}>+ Add subscriber</button></>} />
    <FilterSummary shown={shown.length} total={subscribers.length} active={filter !== 'all' || !!q.trim()} onClear={() => { setFilter('all'); setQ('') }} />
    <DataTable head={['Subscriber', 'Status', 'Discount code', '']} minWidth={600}
      empty={subscribers.length === 0 ? <Empty title="No subscribers yet" body="People who sign up through the popup, the footer or checkout appear here, each with their own welcome discount code." /> : <Empty title="No subscribers found" body="Try a different search or filter." />}
      rows={shown.map(s => ({
        key: s.email,
        cells: [
          <div key="e" className="min-w-0"><p className="truncate font-semibold" style={nm}>{s.email}</p><p className="truncate text-muted" style={nm}>{SOURCE[s.source] ?? s.source} · joined {fmtDate(s.subscribedAt)}</p></div>,
          <Badge key="s">{s.unsubscribed ? 'Unsubscribed' : 'Subscribed'}</Badge>,
          s.discountCode ? <span key="d" className="flex flex-wrap items-center gap-2"><code>{s.discountCode}</code>{s.codeRedeemed ? <Badge>Redeemed</Badge> : <Badge>Active</Badge>}</span> : <span key="d" className="text-muted">—</span>,
          <ActionMenu key="a" label={`Actions for ${s.email}`} items={[
            { label: 'Copy email', onSelect: () => { void navigator.clipboard?.writeText(s.email); toast('Email copied') } },
            { label: 'Copy discount code', disabled: !s.discountCode, onSelect: () => { void navigator.clipboard?.writeText(s.discountCode ?? ''); toast('Code copied') } },
            s.unsubscribed
              ? { label: 'Resubscribe', separatorBefore: true, onSelect: () => run(() => setSubscriberStatusAction(s.email, false), `${s.email} is subscribed again`) }
              : { label: 'Unsubscribe', separatorBefore: true, danger: true, onSelect: () => run(() => setSubscriberStatusAction(s.email, true), `${s.email} is unsubscribed`) },
          ]} />,
        ],
      }))} />
    {adding && <AddSubscriber onClose={() => setAdding(false)} />}
  </>
}

function AddSubscriber({ onClose }: { onClose: () => void }) {
  const { run, pending } = useAction()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  async function submit() {
    setError('')
    const r = await run(() => addSubscriberAction(email), r => (r.already ? 'That person is already subscribed' : 'Added. A welcome email with their discount code was sent.'))
    if (r?.ok) onClose()
    else if (r && !r.ok) setError(r.error ?? 'Could not add the subscriber.')
  }
  return <Sheet title="Add subscriber" onClose={onClose}
    footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary} disabled={pending || !email.trim()} onClick={submit}>{pending ? 'Adding…' : 'Add subscriber'}</button></>}>
    <form className="grid gap-4" onSubmit={e => { e.preventDefault(); void submit() }}>
      {error && <Notice tone="error">{error}</Notice>}
      <p className="text-sm text-muted" style={nm}>They get the same welcome email and single-use discount code as anyone who signs up on the site. Only add people who agreed to hear from you.</p>
      <Field label="Email address"><input type="email" autoFocus className={fieldClass} placeholder="name@example.com" value={email} maxLength={254} onChange={e => setEmail(e.target.value)} /></Field>
    </form>
  </Sheet>
}
