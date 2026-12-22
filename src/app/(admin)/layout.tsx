import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { getDb, mockedServices } from '@/lib/services'
import { stockState } from './_lib/shared'
import { getAdminAccess } from './_lib/guard'
import { signOutAction } from './admin/[[...section]]/actions'
import AdminApp from './admin/[[...section]]/admin-app'
import '../(frontend)/styles.css'

const THEME_SCRIPT = "try{var t=localStorage.getItem('belluxe-theme');if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}"

export const metadata: Metadata = { title: 'Admin | Belluxe Studios', robots: { index: false, follow: false } }

export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  await connection() // never prerender: everything here depends on who is signed in
  const access = await getAdminAccess() // anonymous visitors are redirected to /login?next=/admin

  let body: React.ReactNode
  if (access.kind === 'ok') {
    const db = await getDb()
    const [paid, products, messages] = await Promise.all([db.listOrders({ status: 'paid' }), db.listProducts(), db.listMessages()])
    const stock = products.filter(p => p.availability === 'available' && ['low', 'sold-out'].includes(stockState(p.stock))).length
    // Only the unread COUNT leaves the server here, and only for a verified admin (customers get the Forbidden screen).
    body = <AdminApp admin={{ name: access.session.name, email: access.session.email }} badges={{ orders: paid.length, stock, messages: messages.filter(m => !m.read).length }} mocked={mockedServices()}>{children}</AdminApp>
  } else {
    body = <Forbidden name={access.session.name} email={access.session.email} />
  }
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head><body>{body}</body></html>
}

/** Shown to a signed-in customer who opens /admin. No data is loaded for them. */
function Forbidden({ name, email }: { name: string; email: string }) {
  return <main className="grid min-h-screen place-items-center bg-panel p-6 text-ink">
    <div className="w-full max-w-md rounded-3xl bg-paper p-8 text-center">
      <p className="font-editorial text-3xl">Admins only</p>
      <p className="mt-3 text-muted">You are signed in as {name} ({email}), which is not an admin account. Sign out and use an admin account to manage the store.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <form action={signOutAction}><button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-full bg-ink px-5 text-sm text-paper hover:opacity-85">Sign out</button></form>
        <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-5 text-sm hover:bg-panel">Back to the store</Link>
      </div>
    </div>
  </main>
}
