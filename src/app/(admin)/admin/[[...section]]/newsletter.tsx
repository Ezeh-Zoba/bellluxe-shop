'use client'

// Newsletter hub: sent history and drafts, the composer, the subscriber list and discount codes.
import { useId, useState } from 'react'
import ActionMenu from '@/components/action-menu'
import { fmtDate, fmtDateTime, type DiscountRow, type NewsletterRow, type ProductLite, type SubscriberRow } from '../../_lib/shared'
import Discounts from './discounts'
import Editor, { blankDraft, draftFrom, SentView, type Draft } from './newsletter-editor'
import { deleteNewsletterAction } from './marketing-actions'
import Subscribers from './subscribers'
import { Badge, btnPrimary, Card, Confirm, Empty, nm, PageHead, useAction, SummaryStrip } from './ui'

type Tab = 'campaigns' | 'compose' | 'subscribers' | 'discounts'

export default function Newsletter({ subscribers, newsletters, discounts, products, adminEmail, nowIso }: {
  subscribers: SubscriberRow[]; newsletters: NewsletterRow[]; discounts: DiscountRow[]; products: ProductLite[]; adminEmail: string; nowIso: string
}) {
  const uid = useId()
  const [tab, setTab] = useState<Tab>('campaigns')
  const [draft, setDraft] = useState<Draft>(() => blankDraft(products))
  const [viewing, setViewing] = useState<NewsletterRow | null>(null)
  const [del, setDel] = useState<NewsletterRow | null>(null)
  const { run, pending } = useAction()
  const active = subscribers.filter(s => !s.unsubscribed).length
  const sent = newsletters.filter(n => n.status === 'sent')
  const drafts = newsletters.filter(n => n.status === 'draft')

  const tabs: { v: Tab; n: string }[] = [{ v: 'campaigns', n: 'Newsletters' }, { v: 'compose', n: 'Compose' }, { v: 'subscribers', n: `Subscribers (${active})` }, { v: 'discounts', n: `Discount codes (${discounts.length})` }]
  const edit = (n: NewsletterRow) => { setDraft(draftFrom({ id: n.id, subject: n.subject, preview: n.preview, blocks: n.blocks })); setTab('compose') }
  const duplicate = (n: NewsletterRow) => { setDraft(draftFrom({ id: null, subject: n.subject, preview: n.preview, blocks: n.blocks })); setViewing(null); setTab('compose') }
  const startNew = () => { setDraft(blankDraft(products)); setTab('compose') }
  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex(t => t.v === tab)
    const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1
    if (j < 0) return
    e.preventDefault()
    const next = tabs[(j + tabs.length) % tabs.length]
    setTab(next.v)
    document.getElementById(`${uid}-${next.v}`)?.focus()
  }

  return <>
    <PageHead title="Newsletter" sub="Write emails, send them to your subscribers, and manage who is on the list." />
    <SummaryStrip items={[
      { label: 'Subscribed', value: String(subscribers.filter(s => !s.unsubscribed).length), tone: 'on' },
      { label: 'Unsubscribed', value: String(subscribers.filter(s => s.unsubscribed).length) },
      { label: 'Emails written', value: String(newsletters.length) },
      { label: 'Unused discount codes', value: String(discounts.filter(d => !d.redeemed).length) },
    ]} />
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Newsletter sections" onKeyDown={onKey} className="inline-flex max-w-full overflow-x-auto rounded-full bg-panel p-1">{tabs.map(t => <button key={t.v} id={`${uid}-${t.v}`} role="tab" type="button" aria-selected={tab === t.v} aria-controls={`${uid}-panel`} tabIndex={tab === t.v ? 0 : -1} onClick={() => setTab(t.v)}
          className={`min-h-10 shrink-0 rounded-full px-5 text-sm transition-colors ${tab === t.v ? 'bg-brand text-on-brand' : 'text-muted hover:text-ink'}`}>{t.n}</button>)}</div>
        <button type="button" className={btnPrimary} onClick={startNew}>+ New newsletter</button>
      </div>

      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${tab}`} className="grid grid-cols-[minmax(0,1fr)] gap-6">
        {tab === 'campaigns' && <>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-panel px-4 py-3 sm:grid-cols-4 sm:px-5">
            {([
              ['Subscribed', active.toLocaleString('en-US'), subscribers.length > active ? `${(subscribers.length - active).toLocaleString('en-US')} unsubscribed` : 'will receive emails'],
              ['Sent', String(sent.length), sent[0]?.sentAt ? `last on ${fmtDate(sent[0].sentAt)}` : 'nothing sent yet'],
              ['Drafts', String(drafts.length), drafts.length > 0 ? 'ready to finish' : 'none saved'],
              ['Total recipients', sent.reduce((n, x) => n + (x.recipientCount ?? 0), 0).toLocaleString('en-US'), 'across sent emails'],
            ] as const).map(([k, v, h]) => <div key={k} className="min-w-0"><dt className="truncate text-[11px] uppercase tracking-wider text-muted">{k}</dt><dd className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-2"><span className="font-editorial text-2xl leading-tight">{v}</span><span className="truncate text-xs text-muted" style={nm}>{h}</span></dd></div>)}
          </dl>
          <Card className="overflow-hidden">
            {newsletters.length === 0 ? <Empty title="No newsletters yet" body="Write your first email and send it to your subscribers." action={<button type="button" className={btnPrimary} onClick={startNew}>+ New newsletter</button>} /> :
              <ul className="divide-y divide-line">{newsletters.map(n => { const when = n.status === 'sent' ? `${fmtDateTime(n.sentAt)} · ${(n.recipientCount ?? 0).toLocaleString('en-US')} recipients` : `Saved ${fmtDate(n.createdAt)}`; return <li key={n.id} className="flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-5 sm:py-4">
                <div className="min-w-0 flex-1"><p className="truncate font-semibold" style={{ ...nm, fontSize: '1.05rem' }}>{n.subject || '(No subject yet)'}</p><p className="truncate text-sm text-muted" style={nm}>{n.preview || 'No preview text'}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted sm:hidden" style={nm}><Badge>{n.status === 'sent' ? 'Sent' : 'Draft'}</Badge>{when}</p></div>
                <span className="hidden sm:block"><Badge>{n.status === 'sent' ? 'Sent' : 'Draft'}</Badge></span>
                <p className="hidden w-60 text-sm text-muted sm:block" style={nm}>{when}</p>
                <ActionMenu label={`Actions for ${n.subject || 'untitled newsletter'}`} items={[
                  n.status === 'draft' ? { label: 'Edit draft', onSelect: () => edit(n) } : { label: 'View sent email', onSelect: () => setViewing(n) },
                  { label: 'Duplicate as new draft', onSelect: () => duplicate(n) },
                  ...(n.status === 'draft' ? [{ label: 'Delete draft', danger: true, separatorBefore: true, onSelect: () => setDel(n) }] : []),
                ]} />
              </li> })}</ul>}
          </Card>
        </>}

        {tab === 'compose' && <Editor draft={draft} setDraft={setDraft} products={products} activeSubscribers={active} adminEmail={adminEmail}
          onSaved={id => setDraft(d => ({ ...d, id }))} onSent={() => { setDraft(blankDraft(products)); setTab('campaigns') }} />}
        {tab === 'subscribers' && <Subscribers subscribers={subscribers} />}
        {tab === 'discounts' && <Discounts discounts={discounts} nowIso={nowIso} />}
      </div>
    </div>
    {del && <Confirm danger busy={pending} title="Delete this draft?" confirmLabel="Delete draft" onCancel={() => setDel(null)}
      body={<>“{del.subject || 'Untitled draft'}” will be deleted for good. It has not been sent. Sent newsletters are kept and cannot be deleted.</>}
      onConfirm={async () => {
        const r = await run(() => deleteNewsletterAction(del.id), 'Draft deleted')
        if (r?.ok) { if (draft.id === del.id) setDraft(blankDraft(products)); setDel(null) }
        else if (r) setDel(null)
      }} />}
    {viewing?.html != null && <SentView subject={viewing.subject} html={viewing.html} meta={`Sent ${fmtDateTime(viewing.sentAt)} to ${(viewing.recipientCount ?? 0).toLocaleString('en-US')} subscribers`} onClose={() => setViewing(null)} onDuplicate={() => duplicate(viewing)} />}
  </>
}
