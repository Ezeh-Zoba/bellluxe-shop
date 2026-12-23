'use client'

// The "Sign out" button on the Forbidden screen (a server layout). useFormStatus gives it a pending state while the
// sign-out action runs and redirects to the login page.
import { useFormStatus } from 'react-dom'
import { SubmitButton } from '@/components/spinner'
import { signOutAction } from './actions'

function Button() {
  const { pending } = useFormStatus()
  return <SubmitButton pending={pending} pendingLabel="Signing out…" className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-5 text-sm text-on-brand hover:opacity-85 disabled:opacity-70">Sign out</SubmitButton>
}

export default function SignOutForm() {
  return <form action={signOutAction}><Button /></form>
}
