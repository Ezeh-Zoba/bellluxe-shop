'use client'

// Collections (campaigns): the groups and edits shown on the storefront. Products join a collection from the product form.
import { useState } from 'react'
import ActionMenu from '@/components/action-menu'
import type { Campaign } from '@/lib/types'
import { uniqueSlug, type CollectionInput, type ProductLite } from '../../_lib/shared'
import { createCollectionAction, deleteCollectionAction, updateCollectionAction } from './actions'
import ImageUpload from './image-upload'
import { Badge, btn, btnPrimary, Card, Confirm, Empty, Field, fieldClass, Notice, nm, PageHead, Sheet, Switch, Thumb, useAction } from './ui'

export default function Collections({ campaigns, products }: { campaigns: Campaign[]; products: ProductLite[] }) {
  const { run, pending } = useAction()
  const [form, setForm] = useState<Campaign | 'new' | null>(null)
  const [del, setDel] = useState<Campaign | null>(null)
  const members = (slug: string) => products.filter(p => p.collection === slug)

  return <>
    <PageHead title="Collections" sub="Group products into campaigns and edits. Changes show on the store straight away.">
      <button type="button" className={btnPrimary} onClick={() => setForm('new')}>+ New collection</button>
    </PageHead>
    {campaigns.length === 0
      ? <Card><Empty title="No collections yet" body="Create one, then pick it in the product form to add products to it." action={<button type="button" className={btnPrimary} onClick={() => setForm('new')}>+ New collection</button>} /></Card>
      : <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] sm:gap-4">{campaigns.map(c => {
        const items = members(c.slug)
        // Phones: a compact card with a 4:3 image on the left so several fit on a screen; larger screens: image band on top.
        return <Card key={c.slug} className="flex overflow-hidden sm:block">
          <div className="cutout relative aspect-[4/3] w-24 shrink-0 self-start overflow-hidden bg-[#eeece6] sm:aspect-auto sm:h-44 sm:w-auto">
            {c.image ? <img src={c.image.url} alt={c.image.alt} className="absolute inset-0 size-full object-contain p-2" />
              : items.length > 0 ? <div className="absolute inset-0 grid grid-cols-3 gap-px">{items.slice(0, 3).map(p => p.photo?.url ? <img key={p.slug} src={p.photo.url} alt="" className="size-full min-h-0 min-w-0 object-contain p-2" /> : <span key={p.slug} />)}</div>
                : <span className="absolute inset-0 grid place-items-center text-sm text-muted" style={nm}>No image yet</span>}
          </div>
          <div className="flex min-w-0 flex-1 items-start justify-between gap-2 p-3 pl-3 sm:gap-3 sm:p-5"><div className="min-w-0">
            <h2 className="font-editorial text-lg leading-tight break-words sm:text-2xl">{c.title}</h2>
            <p className="mt-1 text-sm text-muted" style={nm}>{items.length} product{items.length === 1 ? '' : 's'}</p>
            {c.hero && <div className="mt-2"><Badge>Featured</Badge></div>}</div>
            <ActionMenu label={`Actions for ${c.title}`} items={[
              { label: 'Edit collection', onSelect: () => setForm(c) },
              { label: 'View on store', onSelect: () => window.open(`/collections/${encodeURIComponent(c.slug)}`, '_blank', 'noopener') },
              { label: 'Delete', danger: true, separatorBefore: true, onSelect: () => setDel(c) },
            ]} /></div>
        </Card>
      }).concat([<button key="__new" type="button" onClick={() => setForm('new')} className="grid min-h-16 place-items-center rounded-3xl border-2 border-dashed border-line p-4 text-sm text-muted transition-colors hover:border-ink hover:bg-panel hover:text-ink sm:min-h-52" style={nm}><span className="inline-flex items-center gap-2"><span aria-hidden="true" className="text-xl leading-none">+</span>New collection</span></button>])}</div>}

    {form && <CollectionForm campaign={form === 'new' ? null : form} takenSlugs={campaigns.map(c => c.slug)} onClose={() => setForm(null)} />}
    {del && <Confirm danger busy={pending} title="Delete this collection?" confirmLabel="Delete collection" onCancel={() => setDel(null)}
      body={<>“{del.title}” is removed from the store. {members(del.slug).length > 0 ? `Its ${members(del.slug).length} product${members(del.slug).length === 1 ? '' : 's'} stay in the shop but are no longer in a collection.` : 'It has no products.'}</>}
      onConfirm={async () => { const r = await run(() => deleteCollectionAction(del.slug), 'Collection deleted'); if (r?.ok) setDel(null) }} />}
  </>
}

function CollectionForm({ campaign, takenSlugs, onClose }: { campaign: Campaign | null; takenSlugs: string[]; onClose: () => void }) {
  const { run, pending } = useAction()
  const editing = campaign !== null
  const [f, setF] = useState({
    title: campaign?.title ?? '', slug: '', slugTouched: false, eyebrow: campaign?.eyebrow ?? '', description: campaign?.description ?? '',
    imageUrl: campaign?.image?.url ?? '', imageAlt: campaign?.image?.alt ?? '', hero: campaign?.hero ?? false,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [summary, setSummary] = useState('')
  const set = (patch: Partial<typeof f>) => setF(x => ({ ...x, ...patch }))
  const slug = editing ? campaign.slug : f.slugTouched ? f.slug : uniqueSlug(f.title, takenSlugs)
  const bad = (k: string) => (errors[k] ? true : undefined)

  async function submit() {
    const payload: CollectionInput = { slug, title: f.title, eyebrow: f.eyebrow, description: f.description, imageUrl: f.imageUrl, imageAlt: f.imageAlt, hero: f.hero }
    setErrors({}); setSummary('')
    const r = await run(() => (editing ? updateCollectionAction(campaign.slug, payload) : createCollectionAction(payload)), editing ? 'Collection saved' : 'Collection created')
    if (r?.ok) onClose()
    else if (r && !r.ok) { setErrors(r.fieldErrors ?? {}); setSummary(r.error ?? '') }
  }

  return <Sheet title={editing ? 'Edit collection' : 'New collection'} subtitle={campaign?.title} onClose={onClose}
    footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary} disabled={pending} onClick={submit}>{pending ? 'Saving…' : 'Save collection'}</button></>}>
    <div className="grid gap-5">
      {summary && <Notice tone="error">{summary}</Notice>}
      <Field label="Title" error={errors.title}><input className={fieldClass} value={f.title} maxLength={80} aria-invalid={bad('title')} onChange={e => set({ title: e.target.value })} /></Field>
      {editing ? <p className="text-sm text-muted" style={nm}>Link: <code>/collections/{campaign.slug}</code>. It stays the same after creation.</p>
        : <Field label="Link" hint={`Shown as /collections/${slug || '…'}.`} error={errors.slug}><input className={fieldClass} value={slug} maxLength={80} aria-invalid={bad('slug')} onChange={e => set({ slug: e.target.value, slugTouched: true })} /></Field>}
      <Field label="Eyebrow" hint="Small line above the title, for example Belluxe Studios / Campaign 02." error={errors.eyebrow}><input className={fieldClass} value={f.eyebrow} maxLength={80} aria-invalid={bad('eyebrow')} onChange={e => set({ eyebrow: e.target.value })} /></Field>
      <Field label="Description" error={errors.description}><textarea rows={3} className={`${fieldClass} py-2.5`} value={f.description} maxLength={500} aria-invalid={bad('description')} onChange={e => set({ description: e.target.value })} /></Field>
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Image</p>
        <ImageUpload multiple={false} label={f.imageUrl ? 'Replace image' : 'Upload image'} limit={1} onUploaded={u => set({ imageUrl: u.url })} />
        {f.imageUrl && /^(https?:\/\/|\/(?!\/))/.test(f.imageUrl.trim()) && <div className="flex items-center gap-3"><Thumb src={f.imageUrl.trim()} /><button type="button" className="text-sm underline underline-offset-4" onClick={() => set({ imageUrl: '' })}>Remove image</button></div>}
      </div>
      <Field label="Image link" hint="Uploading fills this in. Or paste a full https:// link to a photo." error={errors.imageUrl}><input className={fieldClass} placeholder="https://…" value={f.imageUrl} maxLength={1000} aria-invalid={bad('imageUrl')} onChange={e => set({ imageUrl: e.target.value })} /></Field>
      <Field label="Image alt text" hint="Describes the image for people who cannot see it. Left empty, the title is used." error={errors.imageAlt}><input className={fieldClass} value={f.imageAlt} maxLength={200} aria-invalid={bad('imageAlt')} onChange={e => set({ imageAlt: e.target.value })} /></Field>
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">Feature in the homepage hero<Switch on={f.hero} onChange={v => set({ hero: v })} label="Feature in the homepage hero" /></label>
    </div>
  </Sheet>
}
