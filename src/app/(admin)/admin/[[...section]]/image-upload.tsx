'use client'

// Upload images from the computer. Files go to the server one at a time (a server action with FormData), so each
// file has its own progress and error and one bad file never blocks the others. The server checks size, type and
// the real file contents again; the checks here only give faster feedback.
import { useId, useRef, useState } from 'react'
import { UPLOAD_ACCEPT, UPLOAD_MAX_BYTES, UPLOAD_TYPES } from '../../_lib/shared'
import { uploadImageAction } from './actions'
import { Spinner } from '@/components/spinner'
import { btn, nm, useToast } from './ui'

type Item = { id: number; name: string; state: 'waiting' | 'uploading' | 'done' | 'error'; error?: string }
let n = 0

export default function ImageUpload({ onUploaded, multiple = true, limit = 12, label = 'Upload images' }: {
  /** Called once per finished file, in the order the files were chosen. */
  onUploaded: (file: { url: string; name: string }) => void
  multiple?: boolean
  /** How many more images can be added. */
  limit?: number
  label?: string
}) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const patch = (i: number, p: Partial<Item>) => setItems(list => list.map(x => (x.id === i ? { ...x, ...p } : x)))

  async function start(files: File[]) {
    if (busy || files.length === 0) return
    const take = files.slice(0, Math.max(0, multiple ? limit : 1))
    const rows: Item[] = take.map(f => ({ id: ++n, name: f.name || 'image', state: 'waiting' as const }))
    const skipped = files.length - take.length
    if (skipped > 0) rows.push({ id: ++n, name: `${skipped} more file${skipped === 1 ? '' : 's'}`, state: 'error', error: 'Not added: the photo limit was reached.' })
    setItems(rows)
    setBusy(true)
    let okCount = 0
    let failed = skipped
    for (let k = 0; k < take.length; k++) {
      const f = take[k], row = rows[k]
      if (!UPLOAD_TYPES.includes(f.type)) { failed++; patch(row.id, { state: 'error', error: 'Use a PNG, JPG, WebP, AVIF or GIF image.' }); continue }
      if (f.size > UPLOAD_MAX_BYTES) { failed++; patch(row.id, { state: 'error', error: `Larger than 5 MB (${(f.size / 1048576).toFixed(1)} MB).` }); continue }
      patch(row.id, { state: 'uploading' })
      try {
        const body = new FormData()
        body.set('file', f)
        const r = await uploadImageAction(body)
        if (r.ok) { patch(row.id, { state: 'done' }); okCount++; onUploaded({ url: r.url, name: f.name }) }
        else { failed++; patch(row.id, { state: 'error', error: r.error ?? 'Upload failed.' }) }
      } catch {
        failed++
        patch(row.id, { state: 'error', error: 'Upload failed. The file may be too large for the server, or the connection dropped.' })
      }
    }
    setBusy(false)
    if (okCount > 0) toast.success(okCount === 1 ? 'Image uploaded' : `${okCount} images uploaded`)
    if (failed > 0) toast.error(failed === 1 ? 'One image could not be uploaded. See the list for the reason.' : `${failed} images could not be uploaded. See the list for the reasons.`)
    if (input.current) input.current.value = ''
  }

  const done = items.filter(x => x.state === 'done' || x.state === 'error').length
  const total = items.length
  const atLimit = limit <= 0
  return <div className="grid gap-2">
    <div onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); void start(Array.from(e.dataTransfer.files)) }}
      className={`flex flex-wrap items-center gap-3 rounded-2xl border border-dashed px-4 py-3 transition-colors ${drag ? 'border-ink bg-panel' : 'border-line'}`}>
      <input ref={input} id={id} type="file" className="sr-only" accept={UPLOAD_ACCEPT} multiple={multiple} disabled={busy || atLimit} onChange={e => void start(Array.from(e.target.files ?? []))} />
      <label htmlFor={id} className={`${btn} min-w-40 cursor-pointer has-[:focus-visible]:outline ${busy || atLimit ? 'pointer-events-none opacity-50' : ''}`}>{busy ? <><Spinner />Uploading…</> : label}</label>
      <span className="text-xs text-muted" style={nm}>{atLimit ? 'The photo limit is reached.' : 'or drop files here. PNG, JPG, WebP, AVIF or GIF, up to 5 MB each.'}</span>
    </div>
    {total > 0 && <div role="status" aria-live="polite" className="grid gap-1.5 text-sm" style={nm}>
      {busy && <div className="flex items-center gap-3"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true"><span className="block h-full rounded-full bg-brand-ink transition-[width]" style={{ width: `${(done / total) * 100}%` }} /></span><span className="text-xs text-muted">{done} of {total}</span></div>}
      <ul className="grid gap-1">{items.map(x => <li key={x.id} className="flex items-start gap-2">
        <span aria-hidden="true" className="mt-0.5 w-4 text-center" style={{ color: x.state === 'error' ? '#d1242a' : x.state === 'done' ? '#2f855a' : undefined }}>{x.state === 'done' ? '✓' : x.state === 'error' ? '✕' : x.state === 'uploading' ? '…' : '·'}</span>
        <span className="min-w-0 break-words"><span className="font-semibold">{x.name}</span>{' '}
          {x.state === 'error' ? <span role="alert" className="text-[#d1242a]">{x.error}</span> : <span className="text-muted">{x.state === 'done' ? 'Uploaded' : x.state === 'uploading' ? 'Uploading…' : 'Waiting'}</span>}</span></li>)}</ul>
    </div>}
  </div>
}
