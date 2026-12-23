'use client'

// Shown inside the admin frame when a section fails to load, with a way to try again.
// (Rendered by Next when a section's page throws.)
import { useEffect } from 'react'
import Link from 'next/link'

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return <div role="alert" className="grid place-items-center gap-3 px-6 py-16 text-center">
    <p className="font-editorial text-3xl">This page could not load</p>
    <p className="max-w-md text-muted">Something went wrong while reading the store data. Nothing was changed. Try again, and if it keeps happening, check the server logs.</p>
    <div className="mt-2 flex flex-wrap justify-center gap-2">
      <button type="button" onClick={() => retry()} className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-5 text-sm text-on-brand hover:opacity-85">Try again</button>
      <Link href="/admin" className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-5 text-sm hover:bg-panel">Back to overview</Link>
    </div>
  </div>
}
