// Shared shell for the legal pages (privacy, terms, cookies): header, table of contents, sections,
// "Business details" and "Contact us" blocks. Server component. Mobile first; the contents list becomes a
// sticky side column from lg up.
import Link from 'next/link'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { kicker, plain } from '@/components/ui'
import { BUSINESS, LAST_UPDATED, isPlaceholder, sampleMode } from './business'

export type LegalSection = { id: string; title: string; body: ReactNode }

/** Metadata shared by the legal pages: indexable, with a canonical path for sitemaps. */
export function legalMetadata(path: string, title: string, description: string): Metadata {
  return {
    title: `${title} | Belluxe Studios`,
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: { title: `${title} | Belluxe Studios`, description, url: path, type: 'website' },
  }
}

export const P = ({ children }: { children: ReactNode }) => <p>{children}</p>
export const Ul = ({ children }: { children: ReactNode }) => <ul className="grid list-disc gap-1.5 pl-5 marker:text-muted/60">{children}</ul>
export const H3 = ({ children }: { children: ReactNode }) => <h3 className="mt-2 text-base font-semibold text-ink" style={plain}>{children}</h3>
export const A = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className="text-ink underline underline-offset-4 hover:opacity-70">{children}</Link>

/** Cookie keys in monospace, with a trailing "(local storage)" shown as a small tag. */
function NameCell({ value }: { value: ReactNode }) {
  if (typeof value !== 'string') return <>{value}</>
  const m = value.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  const names = (m ? m[1] : value).split(/,\s*/)
  return <span className="grid justify-items-start gap-1.5">
    <span className="flex flex-wrap gap-x-1.5 gap-y-1">{names.map(n => <code key={n} className="break-all rounded-md bg-panel px-1.5 py-0.5 font-mono text-[13px] font-medium text-ink">{n}</code>)}</span>
    {m && <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-normal leading-4 text-muted">{m[2]}</span>}
  </span>
}

/**
 * Responsive table: a real table from md up; stacked label/value cards on phones (no sideways scrolling).
 * `mono` renders the first column as cookie/storage keys.
 */
export function Table({ caption, head, rows, mono = false }: { caption: string; head: string[]; rows: ReactNode[][]; mono?: boolean }) {
  const first = (cell: ReactNode) => mono ? <NameCell value={cell} /> : cell
  return <>
    <ul aria-label={caption} className="grid gap-3 md:hidden" style={plain}>
      {rows.map((row, i) => <li key={i} className="grid gap-3 rounded-2xl border border-line p-4 text-sm">
        <div className="font-semibold text-ink">{first(row[0])}</div>
        {row.slice(1).map((cell, j) => <div key={j} className="grid gap-0.5"><span className="text-xs font-semibold uppercase tracking-[.08em] text-muted">{head[j + 1]}</span><span>{cell}</span></div>)}
      </li>)}
    </ul>
    <div className="hidden overflow-x-auto md:block" role="region" aria-label={`${caption}, scrolls horizontally`} tabIndex={0}>
      <table className="w-full border-separate border-spacing-0 text-left text-sm" style={plain}>
        <caption className="sr-only">{caption}</caption>
        <thead><tr>{head.map(h => <th key={h} scope="col" className="border-y border-line bg-panel px-3 py-2.5 font-semibold text-ink first:rounded-l-xl first:border-l last:rounded-r-xl last:border-r">{h}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} className={`border-b border-line px-3 py-2.5 align-top ${j === 0 ? 'font-semibold text-ink' : ''}`}>{j === 0 ? first(cell) : cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </>
}

function BusinessDetails({ sample }: { sample: boolean }) {
  // Details still in [square brackets] are shown only in sample mode; a live site never prints a placeholder.
  const rows = sample ? BUSINESS : BUSINESS.filter(([, value]) => !isPlaceholder(value))
  return <dl className="grid gap-x-6 gap-y-2 rounded-2xl border border-line bg-panel p-4 text-sm sm:grid-cols-[auto_1fr]" style={plain}>
    {rows.map(([label, value]) => <div key={label} className="contents">
      <dt className="font-semibold text-ink">{label}</dt>
      <dd className="min-w-0 break-words text-muted">{value}</dd>
    </div>)}
  </dl>
}
const toc = (all: LegalSection[]) => all.map((s, i) => <li key={s.id}><a href={`#${s.id}`} className="flex min-h-11 items-center gap-2 text-muted hover:text-ink lg:min-h-9"><span className="w-6 shrink-0 tabular-nums opacity-60">{i + 1}.</span><span>{s.title}</span></a></li>)

export default function LegalPage({ kick, title, intro, sections, supportEmail }: { kick: string; title: string; intro: string; sections: LegalSection[]; supportEmail: string }) {
  const sample = sampleMode()
  const all: LegalSection[] = [
    ...sections,
    {
      id: 'business-details',
      title: 'Business details',
      body: <>
        <P>{sample ? 'Belluxe Studios is the online store described below. Items in [square brackets] are placeholders for the store owner to complete before launch.' : 'Belluxe Studios is the online store described below.'}</P>
        <BusinessDetails sample={sample} />
      </>,
    },
    {
      id: 'contact-us',
      title: 'Contact us',
      body: <>
        <P>Questions about this page, your data or an order? Write to us and we will reply as soon as we can.</P>
        <P>Email: <A href={`mailto:${supportEmail}`}>{supportEmail}</A>. You can also use the <A href="/contact">contact page</A>.</P>
      </>,
    },
  ]
  // Same container as the other info pages (Contact, FAQ, Shipping) so the left edge lines up.
  return <section className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-9 sm:py-16">
    <header className="max-w-2xl">
      <p className={`${kicker} text-muted`}>{kick}</p>
      <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">{title}</h1>
      <p className="mt-4 text-muted" style={plain}>{intro}</p>
      <p className="mt-3 text-sm text-muted" style={plain}>Last updated: <time dateTime="2026-12-22">{LAST_UPDATED}</time></p>
    </header>

    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:mt-12 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
      {/* Phones: a collapsed "On this page" disclosure so the content starts straight away. */}
      <details className="group rounded-2xl border border-line lg:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-2 [&::-webkit-details-marker]:hidden">
          <span className={`${kicker} text-muted`}>On this page</span>
          <span className="flex items-center gap-2 text-xs text-muted" style={plain}>{all.length} sections<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180"><path d="M6 9l6 6 6-6" /></svg></span>
        </summary>
        <nav aria-label={`${title} contents`} className="border-t border-line px-4 py-2"><ol className="grid text-sm" style={plain}>{toc(all)}</ol></nav>
      </details>
      {/* Desktop: sticky rail. */}
      <nav aria-label={`${title} contents`} className="hidden self-start rounded-2xl border border-line p-4 lg:sticky lg:top-24 lg:block">
        <p className={`${kicker} text-muted`}>On this page</p>
        <ol className="mt-3 grid gap-0.5 text-sm" style={plain}>{toc(all)}</ol>
      </nav>

      <div className="min-w-0 max-w-2xl">
        {all.map((s, i) => <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-24 border-t border-line py-7 first:border-t-0 first:pt-0">
          <h2 id={`${s.id}-h`} className="font-editorial text-2xl leading-tight sm:text-3xl"><span className="mr-2 opacity-50">{i + 1}.</span>{s.title}</h2>
          <div className="mt-4 grid gap-3 text-[15px] leading-relaxed text-muted sm:text-base" style={plain}>{s.body}</div>
        </section>)}
        <p className="mt-4 border-t border-line pt-6 text-sm text-muted" style={plain}>
          See also: <A href="/privacy">Privacy policy</A>, <A href="/terms">Terms of service</A>, <A href="/cookies">Cookie policy</A> and <A href="/shipping-returns">Shipping &amp; returns</A>.
        </p>
      </div>
    </div>
  </section>
}