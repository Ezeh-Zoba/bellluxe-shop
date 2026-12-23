'use client'

// Client islands for the rewards panel: referral link sharing and "email me my code".
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { subscribeToNewsletter, writeNewsletter } from '@/components/newsletter-client'
import { SubmitButton } from '@/components/spinner'
import { useToast } from '@/components/toast'
import { button, outline, plain, primary } from '@/components/ui'
import { useSubmit } from '@/components/use-submit'

async function writeClipboard(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    // Insecure context or blocked permission: fall back to a temporary textarea.
    try {
      const area = document.createElement('textarea')
      area.value = value
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      return ok
    } catch {
      return false
    }
  }
}

/** Copy button that confirms with a toast (the toast is announced to screen readers, so no extra live region here). */
function CopyAction({ value, label, className, ariaLabel }: { value: string; label: string; className: string; ariaLabel: string }) {
  const toast = useToast()
  const [copied, setCopied] = useState(false)
  async function copy() {
    const ok = await writeClipboard(value)
    if (ok) {
      toast.success('Copied.')
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } else toast.error('Could not copy. Select the text and copy it manually.')
  }
  return <button type="button" onClick={copy} aria-label={ariaLabel} className={className}>{copied ? 'Copied' : label}</button>
}

export function ReferralLink({ code, link, message }: { code: string; link: string; message: string }) {
  const [full, setFull] = useState(link)
  const [canShare, setCanShare] = useState(false)
  useEffect(() => {
    // Friends need an absolute link. Keep the path the domain built, and put it on NEXT_PUBLIC_SITE_URL when that is set,
    // otherwise on the address this browser is using (never a hard-coded localhost port).
    try {
      const url = new URL(link, location.origin)
      const site = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '')
      setFull(`${site || location.origin}${url.pathname}${url.search}`)
    } catch { /* keep the link as given */ }
    setCanShare(typeof navigator.share === 'function')
  }, [link])
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${message} ${full}`)}`
  return <div className="grid gap-3">
    <div className="rounded-2xl border border-line bg-panel p-4">
      <p className="text-xs text-muted" style={plain}>Your referral code</p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <code className="min-w-0 break-all font-editorial text-3xl leading-none tracking-wide sm:text-4xl">{code}</code>
        <CopyAction value={code} label="Copy code" className={`${button} min-h-11 bg-ink px-5 text-paper hover:opacity-85`} ariaLabel="Copy referral code" />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <p className="min-w-0 flex-1 basis-48 break-all text-xs text-muted" style={plain}><span className="sr-only">Your referral link: </span>{full}</p>
        <CopyAction value={full} label="Copy link" className={`${outline} min-h-11 px-5`} ariaLabel="Copy referral link" />
      </div>
    </div>
    <div className={`grid gap-2 ${canShare ? 'grid-cols-2' : ''}`}>
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={primary}>Share on WhatsApp</a>
      {canShare && <button type="button" onClick={() => { navigator.share({ title: 'Belluxe Studios', text: message, url: full }).catch(() => { /* cancelled */ }) }} className={outline}>Share…</button>}
    </div>
  </div>
}

/** First-order code missing (account created without the newsletter): subscribe with the account email. */
export function EmailMyCode({ email }: { email: string }) {
  const router = useRouter()
  const { run, pending } = useSubmit()
  const [phase, setPhase] = useState<'idle' | 'done'>('idle')
  const [error, setError] = useState('')
  async function send() {
    setError('')
    const res = await run(() => subscribeToNewsletter(email, 'footer'), { success: 'Code sent. Check your inbox.', error: 'Could not send your code. Please try again.' })
    if (!res) { setError('Could not send your code. Please try again.'); return }
    if (!res.ok) { setError(res.error); return }
    writeNewsletter({ state: 'subscribed', at: Date.now() })
    setPhase('done')
    router.refresh()
  }
  return <div className="mt-4 grid gap-2">
    {phase === 'done'
      ? <p role="status" className="text-sm" style={{ ...plain, fontWeight: 700 }}>Done. Check your inbox for your code.</p>
      : <SubmitButton type="button" onClick={send} pending={pending} pendingLabel="Sending…" className={`${button} bg-paper text-ink hover:opacity-85 disabled:opacity-60`}>Email me my code</SubmitButton>}
    {error && <p role="alert" className="text-sm" style={{ ...plain, fontWeight: 700 }}>{error}</p>}
  </div>
}
