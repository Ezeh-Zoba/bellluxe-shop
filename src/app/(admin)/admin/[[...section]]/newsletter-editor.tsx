'use client'

// Newsletter composer: a block editor with a live preview. Drafts are saved on the server; "Send now" goes through
// the domain layer to every active subscriber. Prices and product details in product blocks come from the catalogue.
import { useEffect, useState } from 'react'
import ActionMenu from '@/components/action-menu'
import { money, type NewsletterInput, type NlBlock, type ProductLite } from '../../_lib/shared'
import { saveNewsletterAction, sendNewsletterAction, sendTestNewsletterAction } from './marketing-actions'
import { SubmitButton } from '@/components/spinner'
import { btn, btnPrimary, Card, Chips, Confirm, Field, fieldClass, Notice, nm, Select, Sheet, useAction, useToast } from './ui'

export type Draft = { id: string | null; subject: string; preview: string; blocks: NlBlock[]; /** JSON of the last saved version, to tell when there are unsaved changes. */ saved: string }
type BlockType = NlBlock['type']

const LABELS: Record<BlockType, string> = { heading: 'Heading', text: 'Text', image: 'Image', product: 'Product', button: 'Button', divider: 'Divider' }
let seq = Date.now() % 1_000_000
const newId = () => ++seq

export const snapshot = (d: Pick<Draft, 'subject' | 'preview' | 'blocks'>) => JSON.stringify({ s: d.subject, p: d.preview, b: d.blocks })
export function blankDraft(products: ProductLite[]): Draft {
  const p = products.find(x => x.availability === 'available')
  const blocks: NlBlock[] = [
    { id: newId(), type: 'heading', text: 'New in at Belluxe' },
    { id: newId(), type: 'text', text: 'Fresh pieces from the studio are live now.\n\nTake a look and tell us what you think.' },
    ...(p ? [{ id: newId(), type: 'product', slug: p.slug } as NlBlock] : []),
    { id: newId(), type: 'button', label: 'Shop the collection', url: '/shop' },
  ]
  const d = { id: null, subject: '', preview: '', blocks }
  return { ...d, saved: snapshot(d) }
}
export const draftFrom = (n: { id: string | null; subject: string; preview: string; blocks: NlBlock[] }): Draft => {
  const d = { id: n.id, subject: n.subject, preview: n.preview, blocks: n.blocks.map(b => ({ ...b })) as NlBlock[] }
  return { ...d, saved: n.id ? snapshot(d) : '' }
}

/* ---------- live preview ---------- */
function EmailPreview({ draft, products, device }: { draft: Draft; products: ProductLite[]; device: 'desktop' | 'mobile' }) {
  return <div className="rounded-2xl bg-panel p-3 sm:p-5">
    <div className="mb-3 flex items-center gap-3 rounded-xl bg-paper px-3 py-2.5 text-sm"><span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-xs font-semibold text-on-brand">B</span>
      <div className="min-w-0"><p className="truncate"><span className="font-semibold">Belluxe Studios</span> <span className="text-muted">· now</span></p><p className="truncate font-semibold" style={nm}>{draft.subject || 'Your subject line appears here'}</p><p className="truncate text-muted">{draft.preview || 'Preview text appears here…'}</p></div></div>
    <div className={`mx-auto overflow-hidden rounded-xl bg-white text-[#191815] shadow-sm transition-all duration-300 ${device === 'mobile' ? 'max-w-[375px]' : 'max-w-[600px]'}`} style={{ fontFamily: 'Georgia, serif' }}>
      <div className="border-b border-[#eee] py-5 text-center"><span className="font-editorial text-3xl">BELLUXE</span><span className="block text-[10px] tracking-[.4em]">STUDIOS</span></div>
      <div className="grid gap-5 px-6 py-7">
        {draft.blocks.length === 0 && <p className="py-10 text-center text-sm text-[#888]">Add a block to start building your email.</p>}
        {draft.blocks.map(b => {
          if (b.type === 'heading') return <h2 key={b.id} className="text-center font-editorial text-3xl leading-tight">{b.text || 'Heading'}</h2>
          if (b.type === 'text') return <div key={b.id} className="grid gap-3 text-[17px] leading-relaxed" style={{ fontFamily: 'Georgia, serif' }}>{(b.text || 'Write something…').split(/\n{2,}/).map((p, i) => <p key={i} style={{ textTransform: 'none', letterSpacing: 'normal' }}>{p}</p>)}</div>
          if (b.type === 'image') return b.src ? <figure key={b.id}><img src={b.src} alt={b.alt} className="w-full rounded-lg" />{b.caption && <figcaption className="mt-2 text-center text-sm text-[#777]">{b.caption}</figcaption>}</figure> : <div key={b.id} className="grid h-40 place-items-center rounded-lg bg-[#f1efe9] text-sm text-[#888]">Image placeholder</div>
          if (b.type === 'product') { const p = products.find(x => x.slug === b.slug); return p ? <div key={b.id} className="overflow-hidden rounded-xl border border-[#eee] text-center"><div className="bg-[#eeece6] p-4">{p.photo && <img src={p.photo.url} alt={p.photo.alt} className="mx-auto aspect-square w-3/4 object-contain mix-blend-multiply" />}</div><div className="p-4"><p className="font-editorial text-xl">{p.name}</p><p className="mt-1">{money(p.price)}</p><span className="mt-3 inline-block rounded-full bg-[#191815] px-6 py-2.5 text-sm text-white">Shop now</span></div></div> : <p key={b.id} className="text-center text-sm text-[#d1242a]">This product is no longer in the catalogue and will be left out.</p> }
          if (b.type === 'button') return <div key={b.id} className="text-center"><span className="inline-block rounded-full bg-[#191815] px-7 py-3 text-sm text-white" style={{ fontFamily: 'var(--font-display)', textTransform: 'uppercase', letterSpacing: '.04em' }}>{b.label || 'Button'}</span></div>
          return <hr key={b.id} className="border-[#eee]" />
        })}
      </div>
      <div className="border-t border-[#eee] bg-[#faf9f6] px-6 py-5 text-center text-xs leading-relaxed text-[#888]">You’re receiving this because you subscribed to Belluxe Studios.<br /><u>Unsubscribe</u> · <u>View in browser</u><br />© {new Date().getFullYear()} Belluxe Studios</div>
    </div>
  </div>
}

/* ---------- editor ---------- */
export default function Editor({ draft, setDraft, products, activeSubscribers, adminEmail, onSaved, onSent }: {
  draft: Draft; setDraft: (f: (d: Draft) => Draft) => void; products: ProductLite[]; activeSubscribers: number; adminEmail: string
  onSaved: (id: string) => void; onSent: () => void
}) {
  const toast = useToast()
  const { run, pending: acting } = useAction()
  // Which button was pressed, held across the save-then-send steps so its spinner never flickers off in between.
  const [busy, setBusy] = useState<'save' | 'test' | 'send' | null>(null)
  const pending = acting || busy !== null
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [gallery, setGallery] = useState<number | null>(null)
  const [confirm, setConfirm] = useState(false)
  const dirty = snapshot(draft) !== draft.saved

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }))
  const setBlock = (id: number, patch: Partial<NlBlock>) => setDraft(d => ({ ...d, blocks: d.blocks.map(b => (b.id === id ? ({ ...b, ...patch } as NlBlock) : b)) }))
  const addBlock = (type: BlockType) => {
    const id = newId()
    const first = products.find(p => p.availability === 'available') ?? products[0]
    const blk: NlBlock = type === 'heading' ? { id, type, text: '' } : type === 'text' ? { id, type, text: '' } : type === 'image' ? { id, type, src: '', alt: '', caption: '' }
      : type === 'product' ? { id, type, slug: first?.slug ?? '' } : type === 'button' ? { id, type, label: 'Shop now', url: '/shop' } : { id, type: 'divider' }
    setDraft(d => ({ ...d, blocks: [...d.blocks, blk] }))
  }
  const move = (id: number, dir: -1 | 1) => setDraft(d => { const i = d.blocks.findIndex(b => b.id === id), j = i + dir; if (j < 0 || j >= d.blocks.length) return d; const a = [...d.blocks];[a[i], a[j]] = [a[j], a[i]]; return { ...d, blocks: a } })
  const dup = (id: number) => setDraft(d => { const i = d.blocks.findIndex(b => b.id === id); const a = [...d.blocks]; a.splice(i + 1, 0, { ...d.blocks[i], id: newId() } as NlBlock); return { ...d, blocks: a } })
  const remove = (id: number) => setDraft(d => ({ ...d, blocks: d.blocks.filter(b => b.id !== id) }))

  const checks = [
    { ok: draft.subject.trim().length > 0, text: 'Subject line is set' },
    { ok: draft.blocks.length > 0, text: 'Email has content' },
    { ok: !draft.blocks.some(b => b.type === 'image' && !b.src.trim()), text: 'Every image block has an image link' },
    { ok: activeSubscribers > 0, text: activeSubscribers > 0 ? `${activeSubscribers.toLocaleString('en-US')} active subscriber${activeSubscribers === 1 ? '' : 's'} will receive it` : 'There are no active subscribers yet' },
  ]
  const ready = checks.every(c => c.ok)

  /** Saves the draft; returns its id, or null when the server rejected it (errors are shown on the fields). */
  async function save(): Promise<string | null> {
    const payload: NewsletterInput = { id: draft.id, subject: draft.subject, preview: draft.preview, blocks: draft.blocks }
    setErrors({})
    const r = await run(() => saveNewsletterAction(payload))
    if (r?.ok) { setDraft(d => ({ ...d, id: r.id, saved: snapshot(payload) })); onSaved(r.id); return r.id }
    if (r && !r.ok) {
      setErrors(r.fieldErrors ?? {})
      if (r.fieldErrors) toast.error(r.error ?? 'Please fix the highlighted fields, then try again.') // useAction only toasts errors without field errors
    }
    return null
  }
  const saveDraft = async () => { setBusy('save'); try { if (await save()) toast('Newsletter draft saved') } finally { setBusy(null) } }
  const sendTest = async () => { setBusy('test'); try { const id = await save(); if (id) await run(() => sendTestNewsletterAction(id), r => `Test email sent to ${r.to}`) } finally { setBusy(null) } }
  async function sendNow() {
    setBusy('send')
    try {
      const id = await save()
      if (!id) { setConfirm(false); return }
      const r = await run(() => sendNewsletterAction(id), r => `Newsletter sent to ${r.recipients.toLocaleString('en-US')} subscriber${r.recipients === 1 ? '' : 's'}`)
      setConfirm(false)
      if (r?.ok) onSent()
    } finally { setBusy(null) }
  }

  const e = (k: string) => errors[k]
  return <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div className="grid gap-5">
      <Card className="grid gap-4 p-5 sm:p-6">
        <h2 className="font-editorial text-2xl">Details</h2>
        {Object.keys(errors).length > 0 && <Notice tone="error">Please fix the highlighted fields.</Notice>}
        <Field label="Subject line" hint={`${draft.subject.length}/60 characters${draft.subject.length > 60 ? ' · may be cut off in inboxes' : ''}`} error={e('subject')}><input className={fieldClass} value={draft.subject} maxLength={150} placeholder="What is the email about?" aria-invalid={e('subject') ? true : undefined} onChange={ev => set({ subject: ev.target.value })} /></Field>
        <Field label="Preview text" hint={`${draft.preview.length}/100 · the text shown next to the subject in the inbox`} error={e('preview')}><input className={fieldClass} value={draft.preview} maxLength={200} aria-invalid={e('preview') ? true : undefined} onChange={ev => set({ preview: ev.target.value })} /></Field>
        <p className="text-sm text-muted" style={nm}>This goes to all active subscribers ({activeSubscribers.toLocaleString('en-US')}). People who unsubscribed are always left out.</p>
      </Card>

      <Card className="grid gap-4 p-5 sm:p-6">
        <div className="flex items-center justify-between"><h2 className="font-editorial text-2xl">Content</h2><p className="text-xs text-muted">{draft.blocks.length} block{draft.blocks.length === 1 ? '' : 's'}</p></div>
        {e('blocks') && <Notice tone="error">{e('blocks')}</Notice>}
        <ol className="grid gap-3">{draft.blocks.map((b, i) => <li key={b.id} className="rounded-2xl border border-line p-4">
          <div className="mb-3 flex items-center justify-between"><span className="text-sm font-semibold uppercase tracking-wider text-muted">{i + 1}. {LABELS[b.type]}</span>
            <ActionMenu label={`Actions for block ${i + 1}, ${LABELS[b.type]}`} items={[
              { label: 'Move up', disabled: i === 0, onSelect: () => move(b.id, -1) }, { label: 'Move down', disabled: i === draft.blocks.length - 1, onSelect: () => move(b.id, 1) },
              { label: 'Duplicate', onSelect: () => dup(b.id) }, { label: 'Delete', danger: true, separatorBefore: true, onSelect: () => remove(b.id) },
            ]} /></div>
          {b.type === 'heading' && <Field label="Heading" error={e(`blocks.${i}.text`)}><input className={fieldClass} placeholder="Heading" value={b.text} maxLength={200} onChange={ev => setBlock(b.id, { text: ev.target.value })} /></Field>}
          {b.type === 'text' && <Field label="Paragraph text" hint="Leave a blank line for a new paragraph." error={e(`blocks.${i}.text`)}><textarea rows={4} className={`${fieldClass} py-2.5`} value={b.text} maxLength={5000} onChange={ev => setBlock(b.id, { text: ev.target.value })} /></Field>}
          {b.type === 'image' && <div className="grid gap-3">
            <Field label="Image link" hint="A full https:// link to the picture." error={e(`blocks.${i}.src`)}><input className={fieldClass} placeholder="https://…" value={b.src} maxLength={1000} aria-invalid={e(`blocks.${i}.src`) ? true : undefined} onChange={ev => setBlock(b.id, { src: ev.target.value })} /></Field>
            <div><button type="button" className={btn} aria-expanded={gallery === b.id} onClick={() => setGallery(gallery === b.id ? null : b.id)}>Choose from store photos</button></div>
            {gallery === b.id && <div className="grid grid-cols-4 gap-2" role="group" aria-label="Store photos">{products.filter(p => p.photo).map(p => <button key={p.slug} type="button" aria-label={`Use the ${p.name} photo`} onClick={() => { setBlock(b.id, { src: p.photo!.url, alt: p.photo!.alt }); setGallery(null) }} className="aspect-square overflow-hidden rounded-xl border border-line bg-[#eeece6] hover:ring-2 hover:ring-ink"><img src={p.photo!.url} alt="" className="size-full object-contain mix-blend-multiply" /></button>)}</div>}
            <Field label="Alt text" hint="Describe the image for people who cannot see it." error={e(`blocks.${i}.alt`)}><input className={fieldClass} value={b.alt} maxLength={200} onChange={ev => setBlock(b.id, { alt: ev.target.value })} /></Field>
            <Field label="Caption (optional)" error={e(`blocks.${i}.caption`)}><input className={fieldClass} value={b.caption} maxLength={200} onChange={ev => setBlock(b.id, { caption: ev.target.value })} /></Field>
          </div>}
          {b.type === 'product' && <Field label="Product" hint="Name, photo and price are taken from the catalogue when the email is saved." error={e(`blocks.${i}.slug`)}><Select label="Product" value={b.slug} placeholder="Choose a product" invalid={!!e(`blocks.${i}.slug`)} onChange={v => setBlock(b.id, { slug: v })}
            options={[...(b.slug && !products.some(p => p.slug === b.slug) ? [{ v: b.slug, n: `${b.slug} (not found)` }] : []), ...products.map(p => ({ v: p.slug, n: p.name, hint: p.reference }))]} /></Field>}
          {b.type === 'button' && <div className="grid gap-3 sm:grid-cols-2"><Field label="Label" error={e(`blocks.${i}.label`)}><input className={fieldClass} value={b.label} maxLength={60} aria-invalid={e(`blocks.${i}.label`) ? true : undefined} onChange={ev => setBlock(b.id, { label: ev.target.value })} /></Field><Field label="Link" hint="A full https:// link, or a path such as /shop." error={e(`blocks.${i}.url`)}><input className={fieldClass} value={b.url} maxLength={1000} aria-invalid={e(`blocks.${i}.url`) ? true : undefined} onChange={ev => setBlock(b.id, { url: ev.target.value })} /></Field></div>}
          {b.type === 'divider' && <p className="text-sm text-muted" style={nm}>A thin line between sections.</p>}
        </li>)}</ol>
        <div role="group" aria-label="Add a block" className="flex flex-wrap gap-2">{(Object.keys(LABELS) as BlockType[]).map(t => <button key={t} type="button" onClick={() => addBlock(t)} className="min-h-10 rounded-full border border-dashed border-line px-4 text-sm hover:border-ink hover:bg-panel">+ {LABELS[t]}</button>)}</div>
      </Card>
    </div>

    <div className="grid gap-4 xl:sticky xl:top-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-editorial text-2xl">Live preview</h2>
        <Chips label="Preview device" value={device} onChange={setDevice} options={[{ v: 'desktop', n: 'Desktop' }, { v: 'mobile', n: 'Mobile' }]} /></div>
      <div className="max-h-[70vh] overflow-y-auto rounded-3xl"><EmailPreview draft={draft} products={products} device={device} /></div>
    </div>

    <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-paper/90 px-4 py-3 shadow-xl backdrop-blur-xl xl:col-span-2">
      <p className="pl-2 text-sm text-muted" style={nm} role="status">{dirty ? 'Unsaved changes. ' : draft.id ? 'Draft saved. ' : ''}{ready ? 'Ready to send.' : `${checks.filter(c => !c.ok).length} thing${checks.filter(c => !c.ok).length > 1 ? 's' : ''} left to finish.`}</p>
      <div className="flex flex-wrap gap-2">
        <SubmitButton type="button" className={btn} pending={busy === 'save'} pendingLabel="Saving…" disabled={pending} onClick={saveDraft}>Save draft</SubmitButton>
        <SubmitButton type="button" className={btn} pending={busy === 'test'} pendingLabel="Sending test…" disabled={pending} onClick={sendTest}>Send test to me</SubmitButton>
        <SubmitButton type="button" className={btnPrimary} pending={busy === 'send'} pendingLabel="Sending…" disabled={pending || !ready} onClick={() => setConfirm(true)}>Send now…</SubmitButton>
      </div>
    </div>

    {confirm && <Confirm busy={pending} title="Send this newsletter?" confirmLabel={`Send to ${activeSubscribers.toLocaleString('en-US')}`} onCancel={() => setConfirm(false)} onConfirm={sendNow}
      body={<><p>“{draft.subject}” goes out now to {activeSubscribers.toLocaleString('en-US')} active subscriber{activeSubscribers === 1 ? '' : 's'}. It cannot be recalled or edited afterwards.</p>
        <ul className="mt-3 grid gap-1.5" aria-label="Checklist">{checks.map(c => <li key={c.text} className="flex items-center gap-2 text-sm"><span aria-hidden="true" className={c.ok ? 'text-[#2f855a]' : 'text-[#d1242a]'}>{c.ok ? '✓' : '!'}</span>{c.text}</li>)}</ul>
        <p className="mt-3 text-sm">A test goes only to {adminEmail}. Use “Send test to me” first if you have not checked it in an inbox.</p></>} />}
  </div>
}

/** Read-only view of a sent newsletter, rendered in a sandboxed frame (no scripts can run in it). */
export function SentView({ subject, html, meta, onClose, onDuplicate }: { subject: string; html: string; meta: string; onClose: () => void; onDuplicate: () => void }) {
  return <Sheet wide title={subject || '(No subject)'} subtitle={meta} onClose={onClose} footer={<><button type="button" className={btn} onClick={onDuplicate}>Duplicate as new draft</button><button type="button" className={btnPrimary} onClick={onClose}>Close</button></>}>
    <iframe title={`Sent email: ${subject}`} sandbox="" srcDoc={html} className="h-[60vh] w-full rounded-2xl border border-line bg-white" />
  </Sheet>
}
