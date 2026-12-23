'use client'

// Discount codes: the single-use welcome codes made for subscribers, referral codes, and codes created by hand.
import Link from 'next/link'
import { useState } from 'react'
import { fmtDate, money, type DiscountInput, type DiscountRow } from '../../_lib/shared'
import { SubmitButton } from '@/components/spinner'
import { createDiscountAction } from './marketing-actions'
import { Badge, btn, btnPrimary, Chips, DataTable, Empty, Field, fieldClass, FilterSummary, Notice, nm, SearchBox, Select, type SelectOption, Sheet, Switch, Toolbar, useAction, useToast } from './ui'

const SOURCE: Record<DiscountRow['source'], string> = { newsletter: 'Newsletter', referral: 'Referral', manual: 'Manual' }
const status = (d: DiscountRow, now: number) => (d.redeemed ? 'Redeemed' : d.expiresAt && Date.parse(d.expiresAt) < now ? 'Expired' : 'Active')
type Filter = 'all' | 'Active' | 'Redeemed' | 'Expired'

export default function Discounts({ discounts, nowIso }: { discounts: DiscountRow[]; nowIso: string }) {
  const now = Date.parse(nowIso)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [adding, setAdding] = useState(false)
  const needle = q.trim().toLowerCase()
  const count = (s: Filter) => discounts.filter(d => s === 'all' || status(d, now) === s).length
  const shown = discounts.filter(d => (filter === 'all' || status(d, now) === filter) && (!needle || `${d.code} ${d.email ?? ''}`.toLowerCase().includes(needle)))

  return <>
    <Toolbar
      tabs={<Chips label="Filter codes" value={filter} onChange={setFilter} options={(['all', 'Active', 'Redeemed', 'Expired'] as const).map(s => ({ v: s, n: s === 'all' ? 'All' : s, count: count(s) }))} />}
      search={<SearchBox value={q} onChange={setQ} label="Search codes" />}
      actions={<button type="button" className={btnPrimary} onClick={() => setAdding(true)}>+ New code</button>} />
    <FilterSummary shown={shown.length} total={discounts.length} active={filter !== 'all' || !!q.trim()} onClear={() => { setFilter('all'); setQ('') }} />
    {/* Phones get a dense list; the table is for wider screens. */}
    {shown.length > 0 && <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-paper sm:hidden">{shown.map(d => <li key={d.code} className="px-4 py-3">
      <div className="flex items-center justify-between gap-3"><code className="min-w-0 truncate font-semibold">{d.code}</code><span className="shrink-0 text-sm font-semibold">{d.type === 'percent' ? `${d.value}% off` : `${money(d.value)} off`}</span></div>
      <p className="mt-1 flex flex-wrap items-center gap-1.5"><Badge>{status(d, now)}</Badge><Badge>{SOURCE[d.source]}</Badge>{d.redeemedByOrder && <Link href={`/admin/orders?open=${encodeURIComponent(d.redeemedByOrder)}`} className="text-xs underline underline-offset-4">{d.redeemedByOrder}</Link>}</p>
      <p className="mt-1.5 text-xs break-words text-muted" style={nm}>{[d.singleUse ? 'Single use' : 'Reusable', d.firstOrderOnly ? 'First order only' : '', d.email ? `For ${d.email}` : '', d.expiresAt ? `Expires ${fmtDate(d.expiresAt)}` : 'No expiry'].filter(Boolean).join(' · ')}</p></li>)}</ul>}
    <div className={shown.length > 0 ? 'max-sm:hidden' : ''}><DataTable head={['Code', 'Offer', 'Status', 'Expires']} minWidth={600} grow={1}
      empty={discounts.length === 0 ? <Empty title="No discount codes yet" body="Welcome codes are created automatically when someone subscribes. You can also make your own." action={<button type="button" className={btnPrimary} onClick={() => setAdding(true)}>+ New code</button>} /> : <Empty title="No codes found" body="Try a different search or filter." />}
      rows={shown.map(d => ({
        key: d.code,
        cells: [
          <div key="c" className="whitespace-nowrap"><code className="font-semibold">{d.code}</code><span className="mt-1 block"><Badge>{SOURCE[d.source]}</Badge></span></div>,
          <div key="o" className="min-w-0"><p className="whitespace-nowrap">{d.type === 'percent' ? `${d.value}% off` : `${money(d.value)} off`}</p><p className="break-words text-muted" style={nm}>{[d.singleUse ? 'Single use' : 'Reusable', d.firstOrderOnly ? 'First order only' : '', d.email ? `Only for ${d.email}` : ''].filter(Boolean).join(' · ')}</p></div>,
          <span key="s" className="flex flex-wrap items-center gap-2"><Badge>{status(d, now)}</Badge>{d.redeemedByOrder && <Link href={`/admin/orders?open=${encodeURIComponent(d.redeemedByOrder)}`} className="text-xs underline underline-offset-4">{d.redeemedByOrder}</Link>}</span>,
          <span key="e" className="whitespace-nowrap text-muted">{d.expiresAt ? fmtDate(d.expiresAt) : 'Never'}</span>,
        ],
      }))} /></div>
    {adding && <NewCode today={nowIso.slice(0, 10)} onClose={() => setAdding(false)} />}
  </>
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const generate = () => `BELLUXE-${Array.from(crypto.getRandomValues(new Uint8Array(6)), b => ALPHABET[b % ALPHABET.length]).join('')}`

function NewCode({ today, onClose }: { today: string; onClose: () => void }) {
  const { run, pending } = useAction()
  const toast = useToast()
  const [f, setF] = useState<DiscountInput>({ code: '', type: 'percent', value: '', email: '', singleUse: true, firstOrderOnly: false, expiresOn: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [summary, setSummary] = useState('')
  const set = (patch: Partial<DiscountInput>) => setF(x => ({ ...x, ...patch }))
  async function submit() {
    setErrors({}); setSummary('')
    const r = await run(() => createDiscountAction(f), r => `Discount ${r.code} created`)
    if (r?.ok) onClose()
    else if (r && !r.ok) {
      setErrors(r.fieldErrors ?? {}); setSummary(r.error ?? '')
      if (r.fieldErrors) toast.error(r.error ?? 'Some fields need fixing. They are marked in the form.')
    }
  }
  return <Sheet title="New discount code" onClose={onClose} footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><SubmitButton type="button" className={btnPrimary} pending={pending} pendingLabel="Creating…" onClick={submit}>Create code</SubmitButton></>}>
    <div className="grid gap-5">
      {summary && <Notice tone="error">{summary}</Notice>}
      <div className="grid gap-2"><Field label="Code" hint="3 to 24 letters, numbers or dashes. Customers type it at checkout." error={errors.code}><input className={fieldClass} value={f.code} maxLength={24} autoCapitalize="characters" aria-invalid={errors.code ? true : undefined} onChange={e => set({ code: e.target.value.toUpperCase() })} /></Field>
        <div><button type="button" className={btn} onClick={() => set({ code: generate() })}>Generate a code</button></div></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" error={errors.type}><Select label="Discount type" value={f.type} onChange={v => set({ type: v })} options={[{ v: 'percent', n: 'Percentage off' }, { v: 'fixed', n: 'Fixed amount off (₦)' }] as SelectOption<DiscountInput['type']>[]} /></Field>
        <Field label={f.type === 'percent' ? 'Percentage (1 to 100)' : 'Amount (₦)'} error={errors.value}><input inputMode="numeric" className={fieldClass} value={f.value} aria-invalid={errors.value ? true : undefined} onChange={e => set({ value: e.target.value })} /></Field>
      </div>
      <Field label="Only for this email (optional)" hint="Leave empty to let anyone use it." error={errors.email}><input type="email" className={fieldClass} value={f.email} maxLength={254} aria-invalid={errors.email ? true : undefined} onChange={e => set({ email: e.target.value })} /></Field>
      <Field label="Expires on (optional)" hint="The code works until the end of that day." error={errors.expiresOn}><input type="date" min={today} className={fieldClass} value={f.expiresOn} aria-invalid={errors.expiresOn ? true : undefined} onChange={e => set({ expiresOn: e.target.value })} /></Field>
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">Single use<Switch on={f.singleUse} onChange={v => set({ singleUse: v })} label="Single use" /></label>
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">First order only<Switch on={f.firstOrderOnly} onChange={v => set({ firstOrderOnly: v })} label="First order only" /></label>
    </div>
  </Sheet>
}
