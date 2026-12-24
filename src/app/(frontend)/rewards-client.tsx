'use client'

// Client islands for the rewards panel: referral link sharing and "email me my code".
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { subscribeToNewsletter, writeNewsletter } from '@/components/newsletter-client'
import { SubmitButton } from '@/components/spinner'
import { button, outline, plain, primary } from '@/components/ui'
import { useSubmit } from '@/components/use-submit'
import CopyField from '@/components/copy-field'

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
    <div className="grid gap-2 rounded-2xl border border-line p-3 sm:p-4">
      <CopyField value={code} label="Your referral code" ariaLabel="Copy referral code" />
      <CopyField long value={full} label="Your referral link" ariaLabel="Copy referral link" />
    </div>
    <div className={`grid gap-2 ${canShare ? 'grid-cols-2' : ''}`}>
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={primary}><span className="hidden min-[420px]:inline">Share on&nbsp;</span>WhatsApp</a>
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
