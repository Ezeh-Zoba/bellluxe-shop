import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { modes } from '@/lib/services'
import { isMockResetTokenValid } from '@/lib/services/auth/mock'
import { resetMockPassword } from './actions'

export const metadata: Metadata = { title: 'Mock password reset | Belluxe Studios', robots: { index: false, follow: false } }

const kicker = 'font-display text-xs uppercase tracking-[.18em] text-muted'
const btn = 'font-display uppercase inline-flex min-h-12 w-full items-center justify-center rounded-full px-6 text-sm'
const field = 'min-h-12 w-full rounded-xl border border-line bg-paper px-4 text-base'

export default async function MockResetPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  if (modes.auth !== 'mock') notFound()
  const { token, error } = await searchParams
  const valid = token ? await isMockResetTokenValid(token) : false

  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-line bg-paper p-6 shadow-sm sm:p-8">
        <p className={kicker}>Test password reset</p>
        <h1 className="mt-3 font-editorial text-3xl sm:text-4xl">Choose a new password</h1>

        {valid && token ? (
          <form action={resetMockPassword} className="mt-6 grid gap-4">
            <input type="hidden" name="token" value={token} />
            <label className="grid gap-1.5 text-sm">New password
              <input type="password" name="password" required minLength={8} autoComplete="new-password" className={field} />
            </label>
            <label className="grid gap-1.5 text-sm">Confirm password
              <input type="password" name="confirm" required minLength={8} autoComplete="new-password" className={field} />
            </label>
            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
            <button type="submit" className={`${btn} bg-brand text-on-brand`}>Save password</button>
          </form>
        ) : (
          <>
            <p className="mt-3 text-muted">This reset link is missing, expired or already used. Request a new one from the forgot password page.</p>
            <Link href="/forgot-password" className={`${btn} mt-8 border border-line`}>Forgot password</Link>
          </>
        )}
      </section>
    </main>
  )
}
