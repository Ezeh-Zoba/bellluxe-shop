'use client'

import Link from 'next/link'
import type { Campaign } from '@/lib/store-data'
import { kicker, outline, pageWidth } from '@/components/ui'
import { Icon, Picture } from './storefront-parts'

export function JournalBanner({ campaign }: { campaign?: Campaign | null }) {
  return <section aria-labelledby="journal-title" className="bg-brand text-on-brand"><div className={`${pageWidth} py-12 sm:py-20`}><div className="grid overflow-hidden rounded-3xl bg-paper text-ink md:min-h-[420px] md:grid-cols-[1.14fr_1fr] lg:flex lg:h-[min(40vw,560px)]"><div className="relative min-h-64 overflow-hidden bg-[#433a30] lg:min-w-0 lg:flex-[1.14] lg:transition-[flex-grow] lg:duration-700 lg:ease-[cubic-bezier(.22,.8,.24,1)] lg:hover:grow-[2.2] motion-reduce:lg:transition-none"><Picture photo={campaign?.image} cover /></div><div className="flex flex-col justify-center overflow-hidden bg-brand-soft px-6 py-10 sm:px-12 sm:py-14 lg:min-w-0 lg:flex-1 lg:px-14 lg:transition-[flex-grow] lg:duration-700 lg:ease-[cubic-bezier(.22,.8,.24,1)] lg:hover:grow-[1.8] motion-reduce:lg:transition-none xl:px-20"><p className={`${kicker} flex items-center gap-2.5 text-brand-ink lg:min-w-72`}><span aria-hidden="true" className="inline-grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-[11px] tracking-normal text-on-brand">04</span><span aria-hidden="true" className="h-px w-6 bg-brand-ink/60" />Studio Journal</p><h2 id="journal-title" className="mt-4 font-sans! text-[2.4rem] font-medium! normal-case! italic leading-[1.02] tracking-normal! sm:text-6xl">Beyond the garment.</h2><p className="mt-4 max-w-sm text-lg leading-relaxed text-muted">A closer look at the forms, contrasts and details that shape the Belluxe showroom.</p><Link className={`${outline} mt-6 self-start`} href="/lookbook">Explore the lookbook <Icon name="right" /></Link></div></div></div></section>
}
