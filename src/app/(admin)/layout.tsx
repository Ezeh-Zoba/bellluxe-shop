import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { BrandMark } from '@/components/brand-logo'
import HoverTips from '@/components/hover-tips'
import { BRAND_ICONS } from '@/lib/brand-icons'
import { getDb, mockedServices } from '@/lib/services'
import { stockState } from './_lib/shared'
import { getAdminAccess } from './_lib/guard'
import MfaGate from './mfa-gate'
import SignOutForm from './admin/[[...section]]/sign-out-form'
import AdminApp from './admin/[[...section]]/admin-app'
import '../(frontend)/styles.css'

const THEME_SCRIPT = "try{var t=localStorage.getItem('belluxe-theme');if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}"

export const metadata: Metadata = { title: 'Admin | Belluxe Studios', robots: { index: false, follow: false }, icons: BRAND_ICONS }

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
  } else if (access.kind === 'mfa') {
    // Signed in as an admin, but the two-step proof is missing: nothing from the admin is loaded or rendered.
    body = <MfaGate enrolled={access.enrolled} name={access.session.name} email={access.session.email} />
  } else {
    body = <Forbidden name={access.session.name} email={access.session.email} />
  }
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head><body>{body}<HoverTips /></body></html>
}

/** Shown to a signed-in customer who opens /admin. No data is loaded for them. */
function Forbidden({ name, email }: { name: string; email: string }) {
  return <main className="grid min-h-screen place-items-center bg-panel p-6 text-ink">
    <div className="w-full max-w-md rounded-3xl bg-paper p-8 text-center">
      <BrandMark className="mx-auto mb-4 size-14" />
      <p className="font-editorial text-3xl">Admins only</p>
      <p className="mt-3 text-muted">You are signed in as {name} ({email}), which is not an admin account. Sign out and use an admin account to manage the store.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <SignOutForm />
        <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-5 text-sm hover:bg-panel">Back to the store</Link>
      </div>
    </div>
  </main>
}
