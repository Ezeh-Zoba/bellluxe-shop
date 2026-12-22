'use client'

// Messages: what customers sent through the contact form. Unread first, search, mark read or unread, reply by email.
import { useMemo, useState } from 'react'
import ActionMenu from '@/components/action-menu'
import { fmtDate, fmtDateTime, type MessageRow } from '../../_lib/shared'
import { markAllMessagesReadAction, setMessageReadAction } from './marketing-actions'
import { Avatar, btn, btnPrimary, Chips, DataTable, Empty, FilterSummary, nm, PageHead, SearchBox, Sheet, Toolbar, useAction } from './ui'

type Filter = 'all' | 'unread'
const SAFE_EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/

const replyHref = (m: MessageRow) => (SAFE_EMAIL.test(m.email)
  ? `mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject?.trim() || 'Your message to Belluxe Studios'}`)}`
  : undefined)

export default function Messages({ messages, initialQuery }: { messages: MessageRow[]; initialQuery?: string }) {
  const { run, pending } = useAction()
  const [q, setQ] = useState(initialQuery ?? '')
  const [filter, setFilter] = useState<Filter>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const unread = messages.filter(m => !m.read).length

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return messages
      .filter(m => (filter === 'all' || !m.read) && (!needle || `${m.name} ${m.email} ${m.subject ?? ''} ${m.message}`.toLowerCase().includes(needle)))
      .sort((a, b) => Number(a.read) - Number(b.read) || b.createdAt.localeCompare(a.createdAt)) // unread first, then newest
  }, [messages, filter, q])
  const open = openId ? messages.find(m => m.id === openId) : undefined

  const setRead = (m: MessageRow, read: boolean) => run(() => setMessageReadAction(m.id, read), read ? 'Marked as read' : 'Marked as unread')
  const view = (m: MessageRow) => { setOpenId(m.id); if (!m.read) void run(() => setMessageReadAction(m.id, true)) } // opening a message reads it

  return <>
    <PageHead title="Messages" sub={unread > 0 ? `${unread} unread. Messages sent from the Contact page appear here.` : 'Messages sent from the Contact page appear here.'}>
      {unread > 0 && <button type="button" className={btn} disabled={pending} onClick={() => run(() => markAllMessagesReadAction(), r => `${r.count} message${r.count === 1 ? '' : 's'} marked as read`)}>Mark all as read</button>}
    </PageHead>
    <Toolbar
      tabs={<Chips label="Filter messages" value={filter} onChange={setFilter} options={[{ v: 'all', n: 'All', count: messages.length }, { v: 'unread', n: 'Unread', count: unread }]} />}
      search={<SearchBox value={q} onChange={setQ} label="Search messages" />} />
    <FilterSummary shown={shown.length} total={messages.length} active={filter !== 'all' || !!q.trim()} onClear={() => { setFilter('all'); setQ('') }} />
    <DataTable head={['From', 'Message', 'Received', '']} minWidth={640} grow={1}
      empty={messages.length === 0 ? <Empty title="No messages yet" body="When a customer uses the contact form, their message shows up here." /> : <Empty title="No messages match" body="Try a different search or filter." />}
      rows={shown.map(m => ({
        key: m.id,
        cells: [
          <div key="f" className="flex items-center gap-3"><Avatar name={m.name} /><div className="min-w-0 flex-1"><p className={`truncate ${m.read ? '' : 'font-bold'}`} style={nm}>{!m.read && <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full bg-[#d1242a] align-middle" />}{m.read ? '' : <span className="sr-only">Unread. </span>}{m.name}</p><p className="truncate text-muted" style={nm}>{m.email}</p></div></div>,
          <button key="m" type="button" onClick={() => view(m)} className="block w-full min-w-0 text-left" style={nm}><span className={`block truncate ${m.read ? '' : 'font-semibold'}`}>{m.subject?.trim() || '(No subject)'}</span><span className="block truncate text-muted">{m.message}</span></button>,
          <span key="d" className="whitespace-nowrap text-muted" style={nm}>{fmtDate(m.createdAt)}</span>,
          <ActionMenu key="a" label={`Actions for the message from ${m.name}`} items={[
            { label: 'Open message', onSelect: () => view(m) },
            { label: m.read ? 'Mark as unread' : 'Mark as read', onSelect: () => setRead(m, !m.read) },
            { label: 'Reply by email', disabled: !replyHref(m), onSelect: () => { const h = replyHref(m); if (h) window.location.assign(h) } },
          ]} />,
        ],
      }))} />
    {open && <Sheet title={open.subject?.trim() || '(No subject)'} subtitle={`${open.name} · ${fmtDateTime(open.createdAt)}`} onClose={() => setOpenId(null)}
      footer={<><button type="button" className={btn} disabled={pending} onClick={() => setRead(open, !open.read)}>{open.read ? 'Mark as unread' : 'Mark as read'}</button>
        {replyHref(open) ? <a href={replyHref(open)} className={btnPrimary}>Reply by email</a> : <span className="text-sm text-muted" style={nm}>This email address looks invalid.</span>}</>}>
      <div className="grid gap-4">
        <p className="text-sm" style={nm}><span className="text-muted">From </span>{open.name} · <span className="break-all">{open.email}</span></p>
        <p className="whitespace-pre-wrap break-words rounded-2xl bg-panel p-4 text-sm" style={nm}>{open.message}</p>
      </div>
    </Sheet>}
  </>
}
