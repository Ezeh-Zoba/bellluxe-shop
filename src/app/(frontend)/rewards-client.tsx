'use client'

// Client islands for the rewards panel: referral link sharing and "email me my code".
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import CopyButton from '@/components/copy-button'
import { subscribeToNewsletter, writeNewsletter } from '@/components/newsletter-client'
import { button, outline, plain } from '@/components/ui'

export function ReferralLink({ link, message }: { link: string; message: string }) {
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
    <div className="flex items-center gap-2 rounded-2xl border border-line bg-panel p-2 pl-4">
      <input readOnly aria-label="Your referral link" value={full} onFocus={e => e.currentTarget.select()} className="min-w-0 flex-1 truncate bg-transparent text-sm" style={plain} />
      <CopyButton value={full} className={`${button} min-h-10 bg-ink px-4 text-paper hover:opacity-85`} ariaLabel="Copy referral link" />
    </div>
    <div className="flex flex-wrap gap-2">
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={`${outline} min-h-10 px-4`}>Share on WhatsApp</a>
      {canShare && <button type="button" onClick={() => { navigator.share({ title: 'Belluxe Studios', text: message, url: full }).catch(() => { /* cancelled */ }) }} className={`${outline} min-h-10 px-4`}>Share…</button>}
    </div>
  </div>
}

/** First-order code missing (account created without the newsletter): subscribe with the account email. */
export function EmailMyCode({ email }: { email: string }) {
  const router = useRouter()
  const [phase, setPhase] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')
  async function send() {
    setPhase('sending')
    setError('')
    const res = await subscribeToNewsletter(email, 'footer')
    if (!res.ok) { setPhase('idle'); setError(res.error); return }
    writeNewsletter({ state: 'subscribed', at: Date.now() })
    setPhase('done')
    router.refresh()
  }
  return <div className="mt-4 grid gap-2">
    {phase === 'done'
      ? <p role="status" className="text-sm" style={{ ...plain, fontWeight: 700 }}>Done. Check your inbox for your code.</p>
      : <button type="button" onClick={send} disabled={phase === 'sending'} className={`${button} bg-paper text-ink hover:opacity-85 disabled:opacity-60`}>{phase === 'sending' ? 'Sending…' : 'Email me my code'}</button>}
    {error && <p role="alert" className="text-sm" style={{ ...plain, fontWeight: 700 }}>{error}</p>}
  </div>
}
