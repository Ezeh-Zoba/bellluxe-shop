import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { getDb, modes } from '@/lib/services'
import { getMockPayment } from '@/lib/services/payments/mock'
import { completeMockPayment } from './actions'

export const metadata: Metadata = { title: 'Mock checkout | Belluxe Studios', robots: { index: false, follow: false } }

const kicker = 'font-display text-xs uppercase tracking-[.18em] text-muted'
const btn = 'font-display uppercase inline-flex min-h-12 w-full items-center justify-center rounded-full px-6 text-sm'
const plain = 'font-sans normal-case tracking-normal'
const naira = (n: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n)

type Search = { reference?: string; amount?: string; callback?: string }

export default async function MockCheckoutPage({ searchParams }: { searchParams: Promise<Search> }) {
  if (modes.payments !== 'mock') notFound()
  const { reference, amount, callback } = await searchParams

  if (!reference) {
    return (
      <Shell>
        <h1 className="mt-3 font-editorial text-3xl">No payment to show</h1>
        <p className="mt-3 text-muted">This page needs a payment reference. Start from the checkout in your bag.</p>
        <Link href="/cart" className={`${btn} mt-8 border border-line`}>Back to bag</Link>
      </Shell>
    )
  }

  const db = await getDb()
  const record = getMockPayment(reference)
  const order = record?.orderId ? await db.getOrder(record.orderId) : await db.getOrderByReference(reference)
  const total = record?.amount ?? order?.total ?? Number(amount)
  const settled = record && record.status !== 'pending' ? record.status : null

  return (
    <Shell>
      <h1 className="mt-3 font-editorial text-3xl sm:text-4xl">Mock payment</h1>
      <p className="mt-3 text-muted">
        No real money moves. This stands in for the Paystack page until PAYMENTS_MODE=live. Pick an outcome to see what the store does next.
      </p>

      <dl className={`${plain} mt-7 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-2xl border border-line bg-panel/50 p-5 text-sm`}>
        <dt className="text-muted">Pay to</dt><dd className="text-right">Belluxe Studios</dd>
        <dt className="text-muted">Order</dt><dd className="text-right">{record?.orderId || order?.id || 'unknown'}</dd>
        {(order?.email || record?.email) && <><dt className="text-muted">Email</dt><dd className="text-right break-all">{order?.email || record?.email}</dd></>}
        {order && <><dt className="text-muted">Items</dt><dd className="text-right">{order.lines.reduce((n, l) => n + l.qty, 0)}</dd></>}
        <dt className="text-muted">Amount</dt>
        <dd className="text-right text-lg font-semibold">{Number.isFinite(total) ? naira(total) : 'unknown'}</dd>
      </dl>
      <p className={`${plain} mt-2 break-all text-xs text-muted`}>Reference {reference}</p>

      {settled ? (
        <div className="mt-7 grid gap-3">
          <p role="status" className="rounded-2xl border border-line bg-panel px-4 py-3 text-sm">
            This payment was already marked {settled === 'success' ? 'successful' : 'failed'}.
          </p>
          {/* A plain anchor on purpose: next/link would prefetch the callback route handler. */}
          <a href={settled === 'success' ? `/api/payments/callback?reference=${encodeURIComponent(reference)}` : '/cart'} className={`${btn} border border-line`}>
            Continue
          </a>
        </div>
      ) : (
        <form action={completeMockPayment} className="mt-7 grid gap-3">
          <input type="hidden" name="reference" value={reference} />
          <input type="hidden" name="callback" value={callback ?? ''} />
          <input type="hidden" name="amount" value={Number.isFinite(total) ? String(total) : ''} />
          <button type="submit" name="outcome" value="success" className={`${btn} bg-brand text-on-brand`}>Pay successfully</button>
          <button type="submit" name="outcome" value="fail" className={`${btn} border border-line`}>Fail payment</button>
          <Link href="/cart" className="mt-1 text-center text-sm text-muted underline underline-offset-4">Cancel and go back to the bag</Link>
        </form>
      )}
    </Shell>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-line bg-paper p-6 shadow-sm sm:p-8">
        <p className={kicker}>Test checkout</p>
        {children}
      </section>
    </main>
  )
}
