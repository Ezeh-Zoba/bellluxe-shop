'use client'

// Newsletter hub: sent history and drafts, the composer, the subscriber list and discount codes.
import { useId, useState } from 'react'
import ActionMenu from '@/components/action-menu'
import { fmtDate, fmtDateTime, type DiscountRow, type NewsletterRow, type ProductLite, type SubscriberRow } from '../../_lib/shared'
import Discounts from './discounts'
import Editor, { blankDraft, draftFrom, SentView, type Draft } from './newsletter-editor'
import { deleteNewsletterAction } from './marketing-actions'
import Subscribers from './subscribers'
import { Badge, btnPrimary, Card, Confirm, Empty, nm, PageHead, Stat, useAction } from './ui'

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

  const tabs: { v: Tab; n: string }[] = [{ v: 'campaigns', n: 'Newsletters' }, { v: 'compose', n: 'Compose' }, { v: 'subscribers', n: `Subscribers (${subscribers.length})` }, { v: 'discounts', n: `Discount codes (${discounts.length})` }]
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Newsletter sections" onKeyDown={onKey} className="inline-flex max-w-full overflow-x-auto rounded-full bg-panel p-1">{tabs.map(t => <button key={t.v} id={`${uid}-${t.v}`} role="tab" type="button" aria-selected={tab === t.v} aria-controls={`${uid}-panel`} tabIndex={tab === t.v ? 0 : -1} onClick={() => setTab(t.v)}
          className={`min-h-10 shrink-0 rounded-full px-5 text-sm transition-colors ${tab === t.v ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}>{t.n}</button>)}</div>
        <button type="button" className={btnPrimary} onClick={startNew}>+ New newsletter</button>
      </div>

      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${tab}`} className="grid grid-cols-[minmax(0,1fr)] gap-6">
        {tab === 'campaigns' && <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat compact label="Active subscribers" value={active.toLocaleString('en-US')} />
            <Stat compact label="Newsletters sent" value={String(sent.length)} />
            <Stat compact label="Drafts" value={String(drafts.length)} />
            <Stat compact label="Last sent" value={sent[0]?.sentAt ? fmtDate(sent[0].sentAt) : '—'} />
          </div>
          <Card className="overflow-hidden">
            {newsletters.length === 0 ? <Empty title="No newsletters yet" body="Write your first email and send it to your subscribers." action={<button type="button" className={btnPrimary} onClick={startNew}>+ New newsletter</button>} /> :
              <ul className="divide-y divide-line">{newsletters.map(n => <li key={n.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1"><p className="truncate font-semibold" style={{ ...nm, fontSize: '1.05rem' }}>{n.subject || '(No subject yet)'}</p><p className="truncate text-sm text-muted" style={nm}>{n.preview || 'No preview text'}</p></div>
                <Badge>{n.status === 'sent' ? 'Sent' : 'Draft'}</Badge>
                <p className="hidden w-60 text-sm text-muted sm:block" style={nm}>{n.status === 'sent' ? `${fmtDateTime(n.sentAt)} · ${(n.recipientCount ?? 0).toLocaleString('en-US')} recipients` : `Saved ${fmtDate(n.createdAt)}`}</p>
                <ActionMenu label={`Actions for ${n.subject || 'untitled newsletter'}`} items={[
                  n.status === 'draft' ? { label: 'Edit draft', onSelect: () => edit(n) } : { label: 'View sent email', onSelect: () => setViewing(n) },
                  { label: 'Duplicate as new draft', onSelect: () => duplicate(n) },
                  ...(n.status === 'draft' ? [{ label: 'Delete draft', danger: true, separatorBefore: true, onSelect: () => setDel(n) }] : []),
                ]} />
              </li>)}</ul>}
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
