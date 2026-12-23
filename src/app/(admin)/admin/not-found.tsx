import Link from 'next/link'

// An unknown admin section, shown inside the admin frame.
export default function AdminNotFound() {
  return <div className="grid place-items-center gap-3 px-6 py-16 text-center">
    <p className="font-editorial text-3xl">Page not found</p>
    <p className="max-w-md text-muted">There is no admin page at this address. Use the menu to pick a section.</p>
    <Link href="/admin" className="mt-2 inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-5 text-sm text-on-brand hover:opacity-85">Back to overview</Link>
  </div>
}
