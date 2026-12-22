// Shared shell for the legal pages (privacy, terms, cookies): header, table of contents, sections,
// "Business details" and "Contact us" blocks. Server component. Mobile first; the contents list becomes a
// sticky side column from lg up.
import Link from 'next/link'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { kicker, pageWidth, plain } from '@/components/ui'
import { BUSINESS, LAST_UPDATED } from './business'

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

/** Simple responsive table (scrolls sideways on narrow screens). */
export function Table({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return <div className="-mx-1 overflow-x-auto px-1" role="region" aria-label={`${caption}, scrolls horizontally`} tabIndex={0}>
    <table className="w-full min-w-[34rem] border-separate border-spacing-0 text-left text-sm" style={plain}>
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{head.map(h => <th key={h} scope="col" className="border-y border-line bg-panel px-3 py-2.5 font-semibold text-ink first:rounded-l-xl first:border-l last:rounded-r-xl last:border-r">{h}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} className={`border-b border-line px-3 py-2.5 align-top ${j === 0 ? 'font-semibold text-ink' : ''}`}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>
}

function BusinessDetails() {
  return <dl className="grid gap-x-6 gap-y-2 rounded-2xl border border-line bg-panel p-4 text-sm sm:grid-cols-[auto_1fr]" style={plain}>
    {BUSINESS.map(([label, value]) => <div key={label} className="contents">
      <dt className="font-semibold text-ink">{label}</dt>
      <dd className="min-w-0 break-words text-muted">{value}</dd>
    </div>)}
  </dl>
}

export default function LegalPage({ kick, title, intro, sections, supportEmail }: { kick: string; title: string; intro: string; sections: LegalSection[]; supportEmail: string }) {
  const all: LegalSection[] = [
    ...sections,
    {
      id: 'business-details',
      title: 'Business details',
      body: <>
        <P>Belluxe Studios is the online store described below. Items in [square brackets] are placeholders for the store owner to complete before launch.</P>
        <BusinessDetails />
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
  return <section className={`${pageWidth} py-10 sm:py-16`}>
    <div className="mx-auto max-w-5xl">
      <header className="max-w-2xl">
        <p className={`${kicker} text-muted`}>{kick}</p>
        <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">{title}</h1>
        <p className="mt-4 text-muted" style={plain}>{intro}</p>
        <p className="mt-3 text-sm text-muted" style={plain}>Last updated: <time dateTime="2026-12-22">{LAST_UPDATED}</time></p>
      </header>

      <div className="mt-8 grid gap-8 lg:mt-12 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
        <nav aria-label={`${title} contents`} className="self-start rounded-2xl border border-line p-4 lg:sticky lg:top-24">
          <p className={`${kicker} text-muted`}>On this page</p>
          <ol className="mt-3 grid gap-0.5 text-sm" style={plain}>
            {all.map((s, i) => <li key={s.id}><a href={`#${s.id}`} className="flex min-h-9 items-center gap-2 text-muted hover:text-ink"><span className="w-5 shrink-0 tabular-nums opacity-60">{i + 1}.</span><span>{s.title}</span></a></li>)}
          </ol>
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
    </div>
  </section>
}
