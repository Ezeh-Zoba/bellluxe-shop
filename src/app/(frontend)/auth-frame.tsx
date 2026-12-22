// Two-column frame shared by /login, /signup and /forgot-password (server component).
// Phones: heading, then the form straight away. The benefits are a one-line summary (signup) or hidden entirely;
// the full list only appears beside the form from md up, and never on the reset page.
import type { ReactNode } from 'react'
import { kicker } from '@/components/ui'

const benefits = (percent: number) => [
  'Order history and live tracking',
  'Saved delivery addresses',
  percent > 0 ? `Your ${percent}% first-order code and referral rewards` : 'Referral rewards',
  'Faster checkout',
]

type Props = {
  title: string
  intro: string
  children: ReactNode
  aside?: ReactNode
  /** 'list' = full list from md up (+ a one-line summary on phones when `summary`); 'none' = no benefits at all. */
  benefits?: 'list' | 'none'
  /** Show a one-line benefit summary under the intro on phones (signup). */
  summary?: boolean
  /** First-order discount percent from the store settings. */
  discount?: number
}

export default function AuthFrame({ title, intro, children, aside, benefits: mode = 'none', summary = false, discount = 0 }: Props) {
  const items = benefits(discount)
  return <section className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-9 sm:py-16">
    <div className="grid gap-6 md:grid-cols-2 md:gap-12">
      <div className="min-w-0">
        <p className={`${kicker} text-muted`}>Customer account</p>
        <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">{title}</h1>
        <p className="mt-3 max-w-md text-muted sm:mt-4">{intro}</p>
        {mode === 'list' && <>
          {summary && <p className="mt-3 text-sm text-muted md:hidden">Includes order tracking, saved addresses and rewards.</p>}
          <ul className="mt-8 hidden gap-2 text-sm text-muted md:grid">{items.map(x => <li key={x}>— {x}</li>)}</ul>
        </>}
        {aside}
      </div>
      <div className="grid min-w-0 content-start gap-4 rounded-2xl border border-line p-5 sm:p-8">{children}</div>
    </div>
  </section>
}
