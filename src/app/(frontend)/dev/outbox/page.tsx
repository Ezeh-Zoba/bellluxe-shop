import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { getMail, modes } from '@/lib/services'

export const metadata: Metadata = { title: 'Dev outbox | Belluxe Studios', robots: { index: false, follow: false } }

const kicker = 'font-display text-xs uppercase tracking-[.18em] text-muted'
const plain = 'font-sans normal-case tracking-normal'

// Open links from inside an email preview in a new tab instead of replacing the preview.
const withBase = (html: string) =>
  /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, m => `${m}<base target="_blank">`)
    : /<body[^>]*>/i.test(html)
      ? html.replace(/<body[^>]*>/i, m => `<base target="_blank">${m}`)
      : `<base target="_blank">${html}`

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

export default async function OutboxPage() {
  await connection() // the outbox changes on every request
  if (modes.mail !== 'mock') notFound()
  const emails = await (await getMail()).outbox() // newest first

  return (
    <main className="mx-auto w-full max-w-[980px] px-5 py-10 sm:px-8 sm:py-14">
      <section>
        <p className={kicker}>Dev tools</p>
        <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">Email outbox</h1>
        <p className="mt-4 max-w-2xl text-muted">
          Mail is mocked (MAIL_MODE=mock), so nothing is sent. Every email the store would send lands here, newest first, up to the
          last 200. It is cleared when the server restarts.
        </p>
        <p className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <span className="text-muted">{emails.length} {emails.length === 1 ? 'email' : 'emails'}</span>
          <Link href="/dev/outbox" prefetch={false} className="underline underline-offset-4">Refresh</Link>
          <Link href="/" className="underline underline-offset-4">Back to the store</Link>
        </p>
      </section>

      <section className="mt-8 grid gap-3">
        {emails.length === 0 && (
          <p className="rounded-2xl border border-line bg-panel px-5 py-8 text-center text-muted">
            No emails yet. Sign up, subscribe to the newsletter, request a password reset or place a test order, then refresh.
          </p>
        )}

        {emails.map(email => (
          <details key={email.id} className="group rounded-2xl border border-line bg-panel/40 open:bg-panel/60">
            <summary className="flex list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-3.5 [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="text-muted transition-transform group-open:rotate-90">&#9656;</span>
              <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-[11px]">{email.kind}</span>
              <span className={`${plain} min-w-0 flex-1 basis-60 truncate`}>{email.subject}</span>
              <span className={`${plain} text-xs text-muted`}>{email.to}</span>
              <time dateTime={email.sentAt} className={`${plain} text-xs text-muted`}>{when(email.sentAt)}</time>
            </summary>

            <div className="grid gap-4 border-t border-line p-4">
              <dl className={`${plain} grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm`}>
                <dt className="text-muted">To</dt><dd>{email.to}</dd>
                <dt className="text-muted">Subject</dt><dd>{email.subject}</dd>
                <dt className="text-muted">Kind</dt><dd>{email.kind}</dd>
                <dt className="text-muted">Sent</dt><dd>{when(email.sentAt)}</dd>
              </dl>
              <iframe
                title={`Preview: ${email.subject}`}
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                srcDoc={withBase(email.html)}
                loading="lazy"
                className="h-[560px] w-full rounded-xl border border-line bg-white"
              />
              <details>
                <summary className="text-xs text-muted">Plain text version</summary>
                <pre className={`${plain} mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-paper p-4 text-sm`}>{email.text}</pre>
              </details>
            </div>
          </details>
        ))}
      </section>
    </main>
  )
}
