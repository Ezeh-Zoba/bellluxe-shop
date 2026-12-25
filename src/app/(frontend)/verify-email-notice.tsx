'use client'

// Calm "please verify your email" notice for the account area. Unverified customers can still shop and check out;
// this only offers a Resend button. The server action enforces the resend cooldown, so a second click inside a
// minute comes back as a friendly message.
import { useRouter } from 'next/navigation'
import { useEffect, useTransition } from 'react'
import { SubmitButton } from '@/components/spinner'
import { useToast } from '@/components/toast'
import { outline, plain } from '@/components/ui'
import { resendVerificationAction } from './_actions/verify-email'

export function VerifyEmailNotice({ email }: { email: string }) {
  const router = useRouter()
  const toast = useToast()
  const [pending, start] = useTransition()

  // The mock link sends people back with ?verify=invalid when it has expired; Firebase shows its own page instead.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('verify') !== 'invalid') return
    toast.error('That verification link has expired or is not valid. Send a new one below.')
    url.searchParams.delete('verify')
    window.history.replaceState(null, '', url.pathname + url.search)
  }, [toast])

  function resend() {
    start(async () => {
      const result = await resendVerificationAction()
      if (result.ok) {
        toast.success(result.alreadyVerified ? 'Your email is already verified.' : 'Verification email sent. Check your inbox.')
        router.refresh()
      } else toast.error(result.error)
    })
  }

  return <section aria-labelledby="verify-title" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-soft p-4 text-brand-ink sm:mb-5 sm:px-6">
    <div className="min-w-0 flex-1 basis-60">
      <h2 id="verify-title" className="font-display text-sm uppercase tracking-wide">Please verify your email</h2>
      <p className="mt-1 text-sm" style={plain}>We sent a link to <span className="break-all font-medium">{email}</span>. You can keep shopping in the meantime.</p>
    </div>
    <SubmitButton type="button" onClick={resend} pending={pending} pendingLabel="Sending…" className={`${outline} border-brand-ink/40 px-5`}>Resend email</SubmitButton>
  </section>
}
