'use client'

// Create / edit form for one product. The server re-validates every field and returns errors keyed by field
// ("name", "price", "photos.0.url", "variants.1.color"), which are shown next to the inputs.
import { useEffect, useRef, useState } from 'react'
import type { Product } from '@/lib/types'
import { currencySymbol, type MarketCode, type MarketsConfig } from '@/lib/pricing'
import { pricedMarkets } from '@/lib/pricing/parse'
import { DEFAULT_CATEGORIES, STANDARD_SIZES, stockState, uniqueSlug, type PhotoInput, type ProductInput } from '../../_lib/shared'
import { createProductAction, updateProductAction } from './actions'
import { SubmitButton } from '@/components/spinner'
import ImageUpload from './image-upload'
import { btn, btnPrimary, btnSmall, Field, fieldClass, Notice, nm, Select, type SelectOption, Sheet, Switch, Thumb, useAction, useToast } from './ui'

type PhotoRow = PhotoInput & { key: number }
type VariantRow = { key: number; color: string; sizes: string[]; photos: PhotoRow[]; source?: string }
type Form = {
  slug: string; slugTouched: boolean; name: string; reference: string; price: string; previousPrice: string
  availability: 'available' | 'archive'; categories: string[]; collection: string
  description: string; fit: string; fabric: string; featured: boolean; fresh: boolean
  photos: PhotoRow[]; variants: VariantRow[]; stock: string
  markets: Record<MarketCode, { price: string; previousPrice: string; available: boolean }>
}

/** What the market-price inputs start with: the saved price per market, empty where the product is not sold. */
const marketRows = (src: Product | null, codes: MarketCode[]): Form['markets'] => Object.fromEntries(codes.map(code => {
  const m = src?.markets?.[code]
  return [code, { price: m ? String(m.price) : '', previousPrice: m?.previousPrice ? String(m.previousPrice) : '', available: m?.available !== false }]
}))

let uid = 0
const nextKey = () => ++uid
const toRows = (photos: PhotoInput[]): PhotoRow[] => photos.map(p => ({ key: nextKey(), url: p.url, alt: p.alt }))
const isPreviewable = (u: string) => /^(https?:\/\/|\/(?!\/))/.test(u.trim())
const MAX_PHOTOS = 12
/** Adds an uploaded image to a photo list: empty placeholder rows are replaced, the new row's alt text is left for the admin to fill in. */
const withUpload = (rows: PhotoRow[], url: string): PhotoRow[] => (rows.filter(r => r.url.trim()).length >= MAX_PHOTOS ? rows : [...rows.filter(r => r.url.trim()), { key: nextKey(), url, alt: '' }])
const used = (rows: PhotoRow[]) => rows.filter(r => r.url.trim()).length

/** `product` = edit that product. `template` = start a new product from a copy of another one. */
function initial(product: Product | null, template: Product | null, marketCodes: MarketCode[]): Form {
  const src = product ?? template
  const photos = src?.photos ?? []
  const sameAsCover = (v: Product['variants'][number]) => JSON.stringify(v.photos) === JSON.stringify(photos)
  return {
    slug: product?.slug ?? '', slugTouched: false,
    name: product ? product.name : template ? `${template.name} (copy)` : '',
    reference: src?.reference ?? '', price: src ? String(src.price) : '', previousPrice: src?.previousPrice ? String(src.previousPrice) : '',
    availability: product?.availability ?? 'available', categories: [...(src?.categories ?? [])], collection: src?.collection ?? '',
    description: src?.description ?? '', fit: src?.fit ?? '', fabric: src?.fabric ?? '',
    featured: product?.featured ?? false, fresh: product ? product.fresh : true,
    photos: photos.length ? toRows(photos) : [{ key: nextKey(), url: '', alt: '' }],
    // A colour whose photos are the same as the product's inherits them (the server fills them in), so it starts empty here.
    variants: src ? src.variants.map(v => ({ key: nextKey(), color: v.color ?? '', sizes: [...v.sizes], photos: sameAsCover(v) ? [] : toRows(v.photos), source: product ? v.source : undefined })) : [{ key: nextKey(), color: '', sizes: [], photos: [] }],
    stock: '', markets: marketRows(src, marketCodes),
  }
}

export default function ProductForm({ product, template, collections, existingSlugs, knownCategories, markets, onClose }: {
  product: Product | null; template: Product | null; collections: { slug: string; title: string }[]
  existingSlugs: string[]; knownCategories: string[]; markets: MarketsConfig; onClose: () => void
}) {
  const { run, pending } = useAction()
  const toast = useToast()
  const [f, setF] = useState<Form>(() => initial(product, template, pricedMarkets(markets)))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [summary, setSummary] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const body = useRef<HTMLDivElement>(null)
  const editing = product !== null
  const set = (patch: Partial<Form>) => setF(x => ({ ...x, ...patch }))
  const err = (key: string) => errors[key]
  const bad = (key: string) => (errors[key] ? true : undefined)

  const slug = editing ? product.slug : f.slugTouched ? f.slug : uniqueSlug(f.name, existingSlugs)
  const categories = [...new Set([...DEFAULT_CATEGORIES, ...knownCategories, ...f.categories])]
  const toggleCategory = (c: string) => set({ categories: f.categories.includes(c) ? f.categories.filter(x => x !== c) : [...f.categories, c] })
  const addCategory = () => { const c = newCategory.trim(); if (c && !f.categories.some(x => x.toLowerCase() === c.toLowerCase())) set({ categories: [...f.categories, c] }); setNewCategory('') }

  // After a failed save, move focus to the first field with a problem.
  useEffect(() => { if (Object.keys(errors).length) body.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error]')?.focus() }, [errors])

  async function submit() {
    const payload: ProductInput = {
      slug, name: f.name, reference: f.reference, price: f.price, previousPrice: f.previousPrice, availability: f.availability,
      categories: f.categories, collection: f.collection, description: f.description, fit: f.fit, fabric: f.fabric, featured: f.featured, fresh: f.fresh,
      photos: f.photos.map(({ url, alt }) => ({ url, alt })),
      variants: f.variants.map(v => ({ color: v.color, sizes: v.sizes, photos: v.photos.map(({ url, alt }) => ({ url, alt })), source: v.source })),
      stock: f.stock, markets: f.markets,
    }
    setErrors({}); setSummary('')
    const r = await run(() => (editing ? updateProductAction(product.slug, payload) : createProductAction(payload)), editing ? 'Product updated' : 'Product created')
    if (r?.ok) onClose()
    else if (r && !r.ok) {
      setErrors(r.fieldErrors ?? {}); setSummary(r.error ?? '')
      if (r.fieldErrors) toast.error(r.error ?? 'Some fields need fixing. They are marked in the form.') // useAction only toasts errors without field errors
    }
  }

  return <Sheet wide title={editing ? 'Edit product' : template ? 'Duplicate product' : 'Add product'} subtitle={editing ? product.name : undefined} onClose={onClose}
    footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><SubmitButton type="button" className={btnPrimary} pending={pending} pendingLabel="Saving…" onClick={submit}>Save product</SubmitButton></>}>
    <div ref={body} className="grid gap-7">
      {summary && <Notice tone="error">{summary}</Notice>}

      <Section title="Basics">
        <Field label="Name" error={err('name')}><input className={fieldClass} value={f.name} maxLength={120} aria-invalid={bad('name')} onChange={e => set({ name: e.target.value })} /></Field>
        {editing
          ? <p className="text-sm text-muted" style={nm}>Product link: <code>/shop/{product.slug}</code>. It stays the same after the product is created.</p>
          : <Field label="Product link" hint={`Shown as /shop/${slug || '…'}. Made from the name; change it if you like.`} error={err('slug')}><input className={fieldClass} value={slug} maxLength={80} aria-invalid={bad('slug')} onChange={e => set({ slug: e.target.value, slugTouched: true })} /></Field>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Reference" hint="Optional, for example Edition 01." error={err('reference')}><input className={fieldClass} value={f.reference} maxLength={60} aria-invalid={bad('reference')} onChange={e => set({ reference: e.target.value })} /></Field>
          <Field label="Availability" hint={f.availability === 'archive' ? 'Archived pieces move to the Archive page and cannot be bought.' : 'On sale and visible in the shop.'} error={err('availability')}>
            <Select label="Availability" value={f.availability} invalid={bad('availability')} onChange={v => set({ availability: v })}
              options={[{ v: 'available', n: 'On sale', hint: 'Visible and buyable in the shop' }, { v: 'archive', n: 'Archive', hint: 'Shown on the Archive page only' }] as SelectOption<Form['availability']>[]} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price (₦)" hint="Whole naira, no decimals." error={err('price')}><input inputMode="numeric" className={fieldClass} value={f.price} aria-invalid={bad('price')} onChange={e => set({ price: e.target.value })} /></Field>
          <Field label="Previous price (₦)" hint="Optional. Shown crossed out when it is higher than the price." error={err('previousPrice')}><input inputMode="numeric" className={fieldClass} value={f.previousPrice} aria-invalid={bad('previousPrice')} onChange={e => set({ previousPrice: e.target.value })} /></Field>
        </div>
      </Section>

      <Section title="Prices in other countries" hint="The price shoppers in each country pay, in that country’s currency. Leave the price empty if you do not sell the piece there. Prices are never converted from naira, so a piece without a price simply does not appear in that country.">
        {pricedMarkets(markets).length === 0 && <p className="text-sm text-muted" style={nm}>Only Nigeria is set up. Add a country under Markets to price this piece in another currency.</p>}
        {pricedMarkets(markets).map(code => {
          const cfg = markets.markets[code], row = f.markets[code] ?? { price: '', previousPrice: '', available: true }, sym = currencySymbol(cfg.currency)
          const setRow = (patch: Partial<typeof row>) => set({ markets: { ...f.markets, [code]: { ...row, ...patch } } })
          return <div key={code} className="grid gap-3 rounded-2xl border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">{cfg.name} <span className="font-normal text-muted">({cfg.currency})</span></h4>{!cfg.enabled && <span className="text-xs text-muted" style={nm}>Country is switched off, so shoppers do not see it yet</span>}</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`Price (${sym})`} error={err(`markets.${code}.price`)}><input inputMode="decimal" className={fieldClass} placeholder="Not sold here" value={row.price} aria-invalid={bad(`markets.${code}.price`)} onChange={e => setRow({ price: e.target.value })} /></Field>
              <Field label={`Previous price (${sym})`} hint="Optional. Shown crossed out." error={err(`markets.${code}.previousPrice`)}><input inputMode="decimal" className={fieldClass} value={row.previousPrice} aria-invalid={bad(`markets.${code}.previousPrice`)} onChange={e => setRow({ previousPrice: e.target.value })} /></Field>
            </div>
            <label className="flex min-h-11 items-center justify-between gap-3 text-sm">Not sold in {cfg.name} even though a price is saved<Switch on={!row.available} onChange={v => setRow({ available: !v })} label={`Not sold in ${cfg.name}`} /></label>
          </div>
        })}
      </Section>

      <Section title="Organise">
        <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-semibold">Categories</legend>
          <div className="flex flex-wrap gap-2">{categories.map(c => <button key={c} type="button" aria-pressed={f.categories.includes(c)} onClick={() => toggleCategory(c)} className={`min-h-10 rounded-full border px-4 text-sm transition-colors ${f.categories.includes(c) ? 'border-brand bg-brand text-on-brand' : 'border-line hover:bg-panel'}`}>{c}</button>)}</div>
          <div className="flex gap-2"><input aria-label="New category name" placeholder="Add another category" className={fieldClass} value={newCategory} maxLength={40} onChange={e => setNewCategory(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCategory() } }} /><button type="button" className={btn} disabled={!newCategory.trim()} onClick={addCategory}>Add</button></div>
          {err('categories') && <p role="alert" data-error tabIndex={-1} className="text-xs text-[#d1242a]" style={nm}>{err('categories')}</p>}
        </fieldset>
        <Field label="Collection" error={err('collection')}><Select label="Collection" value={f.collection} invalid={bad('collection')} onChange={v => set({ collection: v })}
          options={[{ v: '', n: 'No collection' }, ...collections.map(c => ({ v: c.slug, n: c.title }))]} /></Field>
      </Section>

      <Section title="Details">
        <Field label="Description" error={err('description')}><textarea rows={4} className={`${fieldClass} py-2.5`} value={f.description} maxLength={2000} aria-invalid={bad('description')} onChange={e => set({ description: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fit" error={err('fit')}><input className={fieldClass} value={f.fit} maxLength={120} aria-invalid={bad('fit')} onChange={e => set({ fit: e.target.value })} /></Field>
          <Field label="Fabric" error={err('fabric')}><input className={fieldClass} value={f.fabric} maxLength={120} aria-invalid={bad('fabric')} onChange={e => set({ fabric: e.target.value })} /></Field>
        </div>
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">Feature on the homepage<Switch on={f.featured} onChange={v => set({ featured: v })} label="Feature on the homepage" /></label>
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">Mark as a new arrival<Switch on={f.fresh} onChange={v => set({ fresh: v })} label="Mark as a new arrival" /></label>
      </Section>

      <Section title="Photos" hint="The first photo is the cover. Upload images or paste image links; the alt text is read aloud to people who cannot see the image.">
        <PhotoList rows={f.photos} onChange={photos => set({ photos })} onUpload={url => setF(x => ({ ...x, photos: withUpload(x.photos, url) }))} errKey="photos" errors={errors} label="Photo" />
        {err('photos') && <p role="alert" className="text-xs text-[#d1242a]" style={nm}>{err('photos')}</p>}
      </Section>

      <Section title="Colours and sizes" hint="Add a colour for each version of the product. Leave every size off for one-size items such as hats.">
        <div className="grid gap-4">{f.variants.map((v, i) => <VariantCard key={v.key} v={v} index={i} count={f.variants.length} errors={errors}
          onUpload={url => setF(x => ({ ...x, variants: x.variants.map(y => (y.key === v.key ? { ...y, photos: withUpload(y.photos, url) } : y)) }))}
          onChange={nv => set({ variants: f.variants.map(x => (x.key === v.key ? nv : x)) })} onRemove={() => set({ variants: f.variants.filter(x => x.key !== v.key) })} />)}</div>
        {err('variants') && <p role="alert" className="text-xs text-[#d1242a]" style={nm}>{err('variants')}</p>}
        <div><button type="button" className={btn} disabled={f.variants.length >= 12} onClick={() => set({ variants: [...f.variants, { key: nextKey(), color: '', sizes: [], photos: [] }] })}>+ Add a colour</button></div>
      </Section>

      <Section title="Stock">
        {editing
          ? <p className="text-sm text-muted" style={nm}>{stockState(product.stock) === 'untracked' ? 'Stock is not tracked for this product.' : `${product.stock} in stock.`} Change the count on the <a href={`/admin/inventory?q=${encodeURIComponent(product.name)}`} className="underline underline-offset-4">Inventory</a> page, so orders and edits never overwrite each other.</p>
          : <Field label="Starting stock" hint="Leave empty if you do not want to count units. Paid orders subtract from the count automatically." error={err('stock')}><input inputMode="numeric" className={fieldClass} value={f.stock} aria-invalid={bad('stock')} onChange={e => set({ stock: e.target.value })} /></Field>}
      </Section>
    </div>
  </Sheet>
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return <section className="grid gap-4"><div><h3 className="font-editorial text-xl">{title}</h3>{hint && <p className="mt-1 text-sm text-muted" style={nm}>{hint}</p>}</div>{children}</section>
}

function PhotoList({ rows, onChange, onUpload, errKey, errors, label }: { rows: PhotoRow[]; onChange: (r: PhotoRow[]) => void; onUpload: (url: string) => void; errKey: string; errors: Record<string, string>; label: string }) {
  const set = (i: number, patch: Partial<PhotoRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= rows.length) return; const a = [...rows];[a[i], a[j]] = [a[j], a[i]]; onChange(a) }
  return <div className="grid gap-3">
    <ImageUpload limit={MAX_PHOTOS - used(rows)} label={`Upload ${label.toLowerCase()}s`} onUploaded={f => onUpload(f.url)} />
    {rows.map((r, i) => <div key={r.key} className="grid gap-3 rounded-2xl border border-line p-3 sm:grid-cols-[48px_minmax(0,1fr)]">
      <Thumb src={isPreviewable(r.url) ? r.url.trim() : undefined} />
      <div className="grid gap-3">
        <Field label={`${label} ${i + 1} link${i === 0 && errKey === 'photos' ? ' (cover)' : ''}`} error={errors[`${errKey}.${i}.url`]}><input className={fieldClass} placeholder="https://…" value={r.url} maxLength={1000} aria-invalid={errors[`${errKey}.${i}.url`] ? true : undefined} onChange={e => set(i, { url: e.target.value })} /></Field>
        <Field label="Alt text" hint="Describe what is in the photo. Left empty, the product name is used." error={errors[`${errKey}.${i}.alt`]}><input className={fieldClass} value={r.alt} maxLength={200} aria-invalid={errors[`${errKey}.${i}.alt`] ? true : undefined} onChange={e => set(i, { alt: e.target.value })} /></Field>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnSmall} disabled={i === 0} aria-label={`Move ${label.toLowerCase()} ${i + 1} up`} onClick={() => move(i, -1)}>Move up</button>
          <button type="button" className={btnSmall} disabled={i === rows.length - 1} aria-label={`Move ${label.toLowerCase()} ${i + 1} down`} onClick={() => move(i, 1)}>Move down</button>
          <button type="button" className={btnSmall} aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>Remove</button>
        </div>
      </div>
    </div>)}
    <div><button type="button" className={btn} disabled={rows.length >= 12} onClick={() => onChange([...rows, { key: nextKey(), url: '', alt: '' }])}>+ Add photo</button></div>
  </div>
}

function VariantCard({ v, index, count, errors, onChange, onUpload, onRemove }: { v: VariantRow; index: number; count: number; errors: Record<string, string>; onChange: (v: VariantRow) => void; onUpload: (url: string) => void; onRemove: () => void }) {
  const [custom, setCustom] = useState('')
  const sizes = [...STANDARD_SIZES, ...v.sizes.filter(s => !STANDARD_SIZES.includes(s))]
  const toggle = (s: string) => onChange({ ...v, sizes: v.sizes.includes(s) ? v.sizes.filter(x => x !== s) : [...v.sizes, s] })
  const addCustom = () => { const s = custom.trim(); if (s && !v.sizes.some(x => x.toLowerCase() === s.toLowerCase())) onChange({ ...v, sizes: [...v.sizes, s] }); setCustom('') }
  const colorErr = errors[`variants.${index}.color`]
  return <div className="grid gap-4 rounded-2xl border border-line p-4">
    <div className="flex items-center justify-between gap-3"><h4 className="text-sm font-semibold uppercase tracking-wider text-muted">Colour {index + 1}</h4>
      {count > 1 && <button type="button" className={btnSmall} aria-label={`Remove colour ${index + 1}`} onClick={onRemove}>Remove</button>}</div>
    <Field label="Colour name" hint={count === 1 ? 'Optional when the product has only one colour.' : undefined} error={colorErr}><input className={fieldClass} placeholder="For example Blue & Cream" value={v.color} maxLength={40} aria-invalid={colorErr ? true : undefined} onChange={e => onChange({ ...v, color: e.target.value })} /></Field>
    <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-semibold">Sizes</legend>
      <div className="flex flex-wrap gap-2">{sizes.map(s => <button key={s} type="button" aria-pressed={v.sizes.includes(s)} onClick={() => toggle(s)} className={`min-h-10 min-w-12 rounded-full border px-3 text-sm transition-colors ${v.sizes.includes(s) ? 'border-brand bg-brand text-on-brand' : 'border-line hover:bg-panel'}`}>{s}</button>)}</div>
      <div className="flex gap-2"><input aria-label="Add another size" placeholder="Another size, for example XS" className={fieldClass} value={custom} maxLength={10} onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }} /><button type="button" className={btn} disabled={!custom.trim()} onClick={addCustom}>Add</button></div>
      {errors[`variants.${index}.sizes`] && <p role="alert" className="text-xs text-[#d1242a]" style={nm}>{errors[`variants.${index}.sizes`]}</p>}
    </fieldset>
    <details className="rounded-xl bg-panel/60 px-4 py-3" open={v.photos.length > 0}><summary className="cursor-pointer text-sm font-semibold">Photos for this colour (optional)</summary>
      <p className="mt-2 mb-3 text-sm text-muted" style={nm}>If you add none, the product photos above are used for this colour.</p>
      <PhotoList rows={v.photos} onChange={photos => onChange({ ...v, photos })} onUpload={onUpload} errKey={`variants.${index}.photos`} errors={errors} label="Colour photo" /></details>
  </div>
}
