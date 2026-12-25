'use client'

// Looks: curated outfits for the storefront Lookbook. A look only stores the product slugs, so photos, prices,
// sizes and stock always come from the catalogue and cannot drift out of date.
import { useState } from 'react'
import ActionMenu from '@/components/action-menu'
import { SubmitButton } from '@/components/spinner'
import type { Look } from '@/lib/types'
import { money, uniqueSlug, type LookInput, type ProductLite } from '../../_lib/shared'
import { createLookAction, deleteLookAction, moveLookAction, updateLookAction } from './actions'
import ImageUpload from './image-upload'
import { Badge, btn, btnPrimary, btnSmall, Card, Confirm, Empty, Field, fieldClass, Notice, nm, PageHead, Sheet, Switch, Thumb, useAction, useToast, SummaryStrip } from './ui'

export default function Looks({ looks, products }: { looks: Look[]; products: ProductLite[] }) {
  const { run, pending } = useAction()
  const [form, setForm] = useState<Look | 'new' | null>(null)
  const [del, setDel] = useState<Look | null>(null)
  const bySlug = new Map(products.map(p => [p.slug, p]))
  const move = (l: Look, d: -1 | 1) => run(() => moveLookAction(l.slug, d))

  return <>
    <PageHead title="Looks" sub="Build outfits from your existing products. They appear on the Lookbook page, and customers can shop each piece. Changes show on the store straight away.">
      <button type="button" className={btnPrimary} onClick={() => setForm('new')}>+ New look</button>
    </PageHead>
    <SummaryStrip items={[
      { label: 'Looks', value: String(looks.length) },
      { label: 'Published', value: String(looks.filter(l => l.published).length), tone: 'on' },
      { label: 'Hidden', value: String(looks.filter(l => !l.published).length), tone: looks.some(l => !l.published) ? 'warn' : 'off' },
    ]} />
    {looks.length === 0
      ? <Card><Empty title="No looks yet" body="Create a look, give it a title and choose two or more products. Prices, sizes and stock are taken from the product, so there is nothing to keep in sync." action={<button type="button" className={btnPrimary} onClick={() => setForm('new')}>+ New look</button>} /></Card>
      : <div className="grid gap-3 sm:gap-4">{looks.map((l, i) => {
        const items = l.products.map(s => bySlug.get(s))
        const missing = items.filter(p => !p).length
        const live = items.filter(p => p && p.availability !== 'archive').length
        return <Card key={l.slug} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:gap-5 sm:p-4">
          <div className="flex shrink-0 gap-1.5 overflow-hidden">
            {l.image ? <Thumb src={l.image.url} alt={l.image.alt} /> : null}
            {items.slice(0, l.image ? 2 : 4).map((p, k) => p?.photo?.url ? <Thumb key={k} src={p.photo.url} alt="" /> : <span key={k} className="size-14 shrink-0 rounded-xl bg-panel" />)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h2 className="font-editorial text-lg leading-tight break-words sm:text-2xl">{l.title}</h2>
              <Badge>{l.published ? 'Published' : 'Draft'}</Badge></div>
            <p className="mt-1 text-sm text-muted" style={nm}>{l.products.length} product{l.products.length === 1 ? '' : 's'}{missing > 0 && <span className="text-danger"> · {missing} no longer in the catalogue</span>}{live < 2 && l.published && <span className="text-warn"> · needs at least 2 available products to show on the store</span>}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className={btnSmall} disabled={pending || i === 0} onClick={() => move(l, -1)} aria-label={`Move ${l.title} earlier`}>↑</button>
            <button type="button" className={btnSmall} disabled={pending || i === looks.length - 1} onClick={() => move(l, 1)} aria-label={`Move ${l.title} later`}>↓</button>
            <button type="button" className={btn} onClick={() => setForm(l)}>Edit</button>
            <ActionMenu label={`Actions for ${l.title}`} items={[
              { label: 'Edit look', onSelect: () => setForm(l) },
              { label: 'View Lookbook', onSelect: () => window.open('/lookbook', '_blank', 'noopener') },
              { label: 'Delete', danger: true, separatorBefore: true, onSelect: () => setDel(l) },
            ]} />
          </div>
        </Card>
      })}</div>}

    {form && <LookForm look={form === 'new' ? null : form} takenSlugs={looks.map(l => l.slug)} products={products} onClose={() => setForm(null)} />}
    {del && <Confirm danger busy={pending} title="Delete this look?" confirmLabel="Delete look" onCancel={() => setDel(null)}
      body={<>“{del.title}” is removed from the Lookbook. The products in it are not affected.</>}
      onConfirm={async () => { const r = await run(() => deleteLookAction(del.slug), 'Look deleted'); if (r?.ok) setDel(null) }} />}
  </>
}

function LookForm({ look, takenSlugs, products, onClose }: { look: Look | null; takenSlugs: string[]; products: ProductLite[]; onClose: () => void }) {
  const { run, pending } = useAction()
  const toast = useToast()
  const editing = look !== null
  const [f, setF] = useState({ title: look?.title ?? '', note: look?.note ?? '', imageUrl: look?.image?.url ?? '', imageAlt: look?.image?.alt ?? '', published: look?.published ?? true })
  const [picked, setPicked] = useState<string[]>(look?.products ?? [])
  const [q, setQ] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [summary, setSummary] = useState('')
  const set = (patch: Partial<typeof f>) => setF(x => ({ ...x, ...patch }))
  const bad = (k: string) => (errors[k] ? true : undefined)
  const bySlug = new Map(products.map(p => [p.slug, p]))
  const shown = products.filter(p => !q.trim() || `${p.name} ${p.reference ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
  const toggle = (slug: string) => setPicked(s => (s.includes(slug) ? s.filter(x => x !== slug) : s.length >= 8 ? s : [...s, slug]))
  const shift = (i: number, d: -1 | 1) => setPicked(s => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n })
  const chosen = picked.map(s => bySlug.get(s)).filter((p): p is ProductLite => !!p)
  const total = chosen.reduce((n, p) => n + p.price, 0)

  async function submit() {
    const payload: LookInput = { slug: editing ? look.slug : uniqueSlug(f.title, takenSlugs), title: f.title, note: f.note, imageUrl: f.imageUrl, imageAlt: f.imageAlt, products: picked, published: f.published }
    setErrors({}); setSummary('')
    const r = await run(() => (editing ? updateLookAction(look.slug, payload) : createLookAction(payload)), editing ? 'Look saved' : 'Look created')
    if (r?.ok) onClose()
    else if (r && !r.ok) {
      setErrors(r.fieldErrors ?? {}); setSummary(r.error ?? '')
      if (r.fieldErrors) toast.error(r.error ?? 'Some fields need fixing. They are marked in the form.')
    }
  }

  return <Sheet title={editing ? 'Edit look' : 'New look'} subtitle={look?.title} onClose={onClose} wide
    footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><SubmitButton type="button" className={btnPrimary} pending={pending} pendingLabel="Saving…" onClick={submit}>Save look</SubmitButton></>}>
    <div className="grid gap-5">
      {summary && <Notice tone="error">{summary}</Notice>}
      <Field label="Title" error={errors.title}><input className={fieldClass} value={f.title} maxLength={80} aria-invalid={bad('title')} onChange={e => set({ title: e.target.value })} /></Field>
      <Field label="Description" hint="A line or two about the occasion or mood. Optional." error={errors.note}><textarea rows={3} className={`${fieldClass} py-2.5`} value={f.note} maxLength={300} aria-invalid={bad('note')} onChange={e => set({ note: e.target.value })} /></Field>
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Editorial image <span className="font-normal text-muted" style={nm}>(optional)</span></p>
        <p className="text-xs text-muted" style={nm}>Shown beside the pieces. Without one, the Lookbook shows the product photos only.</p>
        <ImageUpload multiple={false} label={f.imageUrl ? 'Replace image' : 'Upload image'} limit={1} onUploaded={u => set({ imageUrl: u.url })} />
        {f.imageUrl && /^(https?:\/\/|\/(?!\/))/.test(f.imageUrl.trim()) && <div className="flex items-center gap-3"><Thumb src={f.imageUrl.trim()} /><button type="button" className="text-sm underline underline-offset-4" onClick={() => set({ imageUrl: '', imageAlt: '' })}>Remove image</button></div>}
        <Field label="Image link" hint="Uploading fills this in. Or paste a full https:// link." error={errors.imageUrl}><input className={fieldClass} placeholder="https://…" value={f.imageUrl} maxLength={1000} aria-invalid={bad('imageUrl')} onChange={e => set({ imageUrl: e.target.value })} /></Field>
        <Field label="Image alt text" hint="Describes the image for people who cannot see it. Left empty, the title is used." error={errors.imageAlt}><input className={fieldClass} value={f.imageAlt} maxLength={200} aria-invalid={bad('imageAlt')} onChange={e => set({ imageAlt: e.target.value })} /></Field>
      </div>
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">Show on the Lookbook<Switch on={f.published} onChange={v => set({ published: v })} label="Show on the Lookbook" /></label>

      <fieldset className="grid gap-2"><legend className="text-sm font-semibold">Products in this look ({picked.length} of 8)</legend>
        {errors.products && <p role="alert" className="text-sm text-danger" style={nm}>{errors.products}</p>}
        <input className={fieldClass} type="search" placeholder="Search products" aria-label="Search products" value={q} onChange={e => setQ(e.target.value)} />
        <div className="max-h-64 overflow-y-auto rounded-2xl border border-line">{shown.length === 0 ? <p className="p-3 text-sm text-muted" style={nm}>No products match.</p> : shown.map(p => {
          const on = picked.includes(p.slug)
          return <label key={p.slug} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-line px-3 py-1.5 text-sm last:border-b-0">
            <input type="checkbox" className="size-5 shrink-0 accent-ink" checked={on} disabled={!on && picked.length >= 8} onChange={() => toggle(p.slug)} />
            {p.photo?.url ? <img src={p.photo.url} alt="" className="cutout size-9 shrink-0 object-contain" /> : <span className="size-9 shrink-0 bg-panel" />}
            <span className="min-w-0 flex-1 truncate" style={nm}>{p.name}</span>
            <span className="shrink-0 text-xs text-muted" style={nm}>{p.availability === 'archive' ? 'Archived' : money(p.price)}</span></label>
        })}</div>
      </fieldset>

      <div className="grid gap-2">
        <p className="text-sm font-semibold">Preview <span className="font-normal text-muted" style={nm}>as customers will see it</span></p>
        {chosen.length === 0 ? <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted" style={nm}>Choose products above to preview the look.</p>
          : <div className="rounded-2xl border border-line bg-paper p-3 sm:p-4">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_1fr]">
              {f.imageUrl.trim() && /^(https?:\/\/|\/(?!\/))/.test(f.imageUrl.trim()) && <img src={f.imageUrl.trim()} alt="" className="aspect-[4/5] w-full rounded-xl object-cover" />}
              <div className="min-w-0 sm:col-start-auto">
                <h3 className="font-editorial text-xl leading-tight break-words">{f.title.trim() || 'Untitled look'}</h3>
                {f.note.trim() && <p className="mt-1 text-sm text-muted" style={nm}>{f.note.trim()}</p>}
                <ol className="mt-3 grid gap-2">{chosen.map((p, i) => <li key={p.slug} className="flex items-center gap-3">
                  {p.photo?.url ? <img src={p.photo.url} alt="" className="cutout size-12 shrink-0 object-contain" /> : <span className="size-12 shrink-0 bg-panel" />}
                  <span className="min-w-0 flex-1 text-sm" style={nm}><span className="block truncate">{p.name}</span><span className="text-xs text-muted">{money(p.price)}</span></span>
                  <button type="button" className={btnSmall} disabled={i === 0} onClick={() => shift(i, -1)} aria-label={`Move ${p.name} up`}>↑</button>
                  <button type="button" className={btnSmall} disabled={i === chosen.length - 1} onClick={() => shift(i, 1)} aria-label={`Move ${p.name} down`}>↓</button>
                  <button type="button" className={btnSmall} onClick={() => toggle(p.slug)} aria-label={`Remove ${p.name}`}>Remove</button>
                </li>)}</ol>
                <p className="mt-3 text-sm" style={nm}>Complete the look: <strong>{money(total)}</strong></p>
              </div>
            </div>
          </div>}
      </div>
    </div>
  </Sheet>
}
