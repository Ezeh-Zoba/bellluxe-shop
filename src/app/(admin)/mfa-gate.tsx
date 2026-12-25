'use client'

// The standalone two-step screen an admin sees after signing in, before any admin UI loads. Enrolled admins enter a
// 6-digit code (or a recovery code); admins who have not set it up yet are walked through enrolment, which is mandatory.
// Everything is checked on the server (mfa-actions.ts); this component only collects input and shows the answers.
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { BrandMark } from '@/components/brand-logo'
import { SubmitButton } from '@/components/spinner'
import SignOutForm from './admin/[[...section]]/sign-out-form'
import { beginEnrolAction, confirmEnrolAction, finishEnrolAction, verifyCodeAction, verifyRecoveryAction } from './mfa-actions'

const shell = 'grid min-h-screen place-items-center bg-panel p-6 text-ink'
const card = 'w-full max-w-md rounded-3xl bg-paper p-8'
const field = 'mt-1 block min-h-12 w-full rounded-xl border border-line bg-paper px-4 text-center font-mono text-xl tracking-[0.3em] outline-none focus:border-brand'
const primary = 'inline-flex min-h-11 w-full items-center justify-center rounded-full bg-brand px-5 text-sm text-on-brand hover:opacity-85 disabled:opacity-70'
const link = 'text-sm text-muted underline underline-offset-4 hover:text-ink'

type Setup = { secret: string; url: string; qr: string }

export default function MfaGate({ enrolled, name, email }: { enrolled: boolean; name: string; email: string }) {
  // Confirming the first code makes the server report `enrolled`, but the recovery codes still have to be shown and acknowledged,
  // so the enrolment screens stay up while they are on screen.
  const [codes, setCodes] = useState<string[] | null>(null)
  // Decided once, when the screen first appears: an admin who arrived without set-up stays in the set-up screens until they finish
  // (confirming the first code flips `enrolled` on the server, which must not swap the screen away mid-way).
  const [wizard, setWizard] = useState(!enrolled)
  return <main className={shell}>
    <div className={card}>
      <BrandMark className="mx-auto mb-4 size-14" />
      {!wizard && !codes ? <CodeStep /> : <EnrolSteps email={email} codes={codes} setCodes={setCodes} onAlreadyEnrolled={() => { setWizard(false); setCodes(null) }} />}
      <div className="mt-6 flex flex-col items-center gap-2 border-t border-line pt-5 text-center">
        <p className="text-xs text-muted">Signed in as {name} ({email})</p>
        <SignOutForm />
      </div>
    </div>
  </main>
}

/** Enrolled admin: the 6-digit code, with a recovery code as the fallback. */
function CodeStep() {
  const router = useRouter()
  const [recovery, setRecovery] = useState(false)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  function submit(form: FormData) {
    const code = String(form.get('code') ?? '')
    setError('')
    start(async () => {
      try {
        const res = recovery ? await verifyRecoveryAction(code) : await verifyCodeAction(code)
        if (res.ok) router.refresh()
        else setError(res.error)
      } catch {
        setError('Something went wrong. Check your connection and try again.')
      }
    })
  }

  return <form action={submit} noValidate>
    <h1 className="text-center font-editorial text-3xl">{recovery ? 'Use a recovery code' : 'Enter your 6-digit code'}</h1>
    <p className="mt-3 text-center text-sm text-muted">
      {recovery ? 'Enter one of the recovery codes you saved when you set up two-step sign-in. Each one works once.' : 'Open your authenticator app and type the code it shows for Belluxe Studios.'}
    </p>
    <label className="mt-6 block text-sm">
      <span className="sr-only">{recovery ? 'Recovery code' : '6-digit code'}</span>
      <input key={recovery ? 'r' : 'c'} name="code" autoFocus autoComplete="one-time-code" inputMode={recovery ? 'text' : 'numeric'} maxLength={recovery ? 14 : 7}
        placeholder={recovery ? 'XXXXX-XXXXX' : '000 000'} spellCheck={false} aria-label={recovery ? 'Recovery code' : '6-digit code'} aria-invalid={Boolean(error)} className={field} />
    </label>
    {error && <p role="alert" data-testid="mfa-error" className="mt-3 text-center text-sm text-danger">{error}</p>}
    <SubmitButton pending={pending} pendingLabel="Checking…" className={`${primary} mt-5`}>Continue</SubmitButton>
    <p className="mt-4 text-center">
      <button type="button" className={link} onClick={() => { setRecovery(r => !r); setError('') }}>{recovery ? 'Use my authenticator app instead' : 'Use a recovery code'}</button>
    </p>
  </form>
}

/** Admin without two-step sign-in yet: intro, scan and confirm, then save the recovery codes. */
function EnrolSteps({ email, codes, setCodes, onAlreadyEnrolled }: { email: string; codes: string[] | null; setCodes: (c: string[]) => void; onAlreadyEnrolled: () => void }) {
  const router = useRouter()
  const [setup, setSetup] = useState<Setup | null>(null)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  function begin() {
    setError('')
    start(async () => {
      try {
        const res = await beginEnrolAction()
        if (res.ok) setSetup(res)
        else if (res.alreadyEnrolled) onAlreadyEnrolled() // another tab finished set-up first: ask for a code instead
        else setError(res.error)
      } catch {
        setError('Something went wrong. Check your connection and try again.')
      }
    })
  }

  function confirm(form: FormData) {
    setError('')
    start(async () => {
      try {
        const res = await confirmEnrolAction(String(form.get('code') ?? ''))
        if (res.ok) setCodes(res.recoveryCodes)
        else if (res.alreadyEnrolled) onAlreadyEnrolled()
        else setError(res.error)
      } catch {
        setError('Something went wrong. Check your connection and try again.')
      }
    })
  }

  function finish() {
    setError('')
    start(async () => {
      try {
        const res = await finishEnrolAction()
        if (res.ok) router.refresh()
        else setError(res.error)
      } catch {
        setError('Something went wrong. Check your connection and try again.')
      }
    })
  }

  if (codes) {
    return <div>
      <h1 className="text-center font-editorial text-3xl">Save your recovery codes</h1>
      <p className="mt-3 text-center text-sm text-muted">If you lose your phone, each of these codes lets you sign in once. They are shown <strong>only now</strong>. Store them somewhere safe, such as a password manager.</p>
      <ul data-testid="recovery-codes" className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-panel p-4 text-center font-mono text-sm">
        {codes.map(c => <li key={c}>{c}</li>)}
      </ul>
      <div className="mt-3 flex justify-center">
        <button type="button" className={link} onClick={() => { void navigator.clipboard?.writeText(codes.join('\n')) }}>Copy all codes</button>
      </div>
      <label className="mt-5 flex items-start gap-3 text-sm">
        <input type="checkbox" checked={saved} onChange={e => setSaved(e.target.checked)} className="mt-1 size-4 accent-brand" />
        <span>I have saved these recovery codes</span>
      </label>
      {error && <p role="alert" data-testid="mfa-error" className="mt-3 text-center text-sm text-danger">{error}</p>}
      <button type="button" disabled={!saved || pending} aria-busy={pending} onClick={finish} className={`${primary} mt-5`}>Continue to the admin</button>
    </div>
  }

  if (setup) {
    return <form action={confirm} noValidate>
      <h1 className="text-center font-editorial text-3xl">Scan with your app</h1>
      <p className="mt-3 text-center text-sm text-muted">In an authenticator app (Google Authenticator, Authy, 1Password and similar) add an account by scanning this code.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- a generated inline SVG, not a remote image */}
      <img src={setup.qr} alt={`QR code to add ${email} to your authenticator app`} width={208} height={208} className="mx-auto mt-4 size-52 rounded-xl border border-line bg-white" />
      <p className="mt-4 text-center text-xs text-muted">Cannot scan? Enter this key by hand (time-based):</p>
      <p data-testid="totp-secret" className="mt-1 select-all text-center font-mono text-sm tracking-wider">{setup.secret}</p>
      <p className="mt-1 text-center"><a href={setup.url} className={link}>Open in an authenticator app on this device</a></p>
      <label className="mt-6 block text-sm">Then enter the 6-digit code it shows
        <input name="code" autoFocus autoComplete="one-time-code" inputMode="numeric" maxLength={7} placeholder="000 000" aria-label="6-digit code" aria-invalid={Boolean(error)} className={field} />
      </label>
      {error && <p role="alert" data-testid="mfa-error" className="mt-3 text-center text-sm text-danger">{error}</p>}
      <SubmitButton pending={pending} pendingLabel="Checking…" className={`${primary} mt-5`}>Confirm and turn on</SubmitButton>
    </form>
  }

  return <div>
    <h1 className="text-center font-editorial text-3xl">Set up two-step sign-in</h1>
    <p className="mt-3 text-center text-sm text-muted">Admin accounts need a second step. After your password or Google sign-in, you will enter a 6-digit code from an authenticator app on your phone. This takes about a minute and is required to open the admin.</p>
    {error && <p role="alert" data-testid="mfa-error" className="mt-3 text-center text-sm text-danger">{error}</p>}
    <button type="button" disabled={pending} aria-busy={pending} onClick={begin} className={`${primary} mt-6`}>{pending ? 'Preparing…' : 'Start set-up'}</button>
  </div>
}
