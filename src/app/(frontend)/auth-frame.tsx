// Two-column frame shared by /login, /signup and /forgot-password (server component).
import type { ReactNode } from 'react'
import { kicker, pageWidth } from '@/components/ui'

const BENEFITS = ['Order history and live tracking', 'Saved delivery addresses', 'Your 5% first-order code and referral rewards', 'Faster checkout']

export default function AuthFrame({ title, intro, children, aside }: { title: string; intro: string; children: ReactNode; aside?: ReactNode }) {
  return <section className={`${pageWidth} py-16`}>
    <div className="grid gap-12 md:grid-cols-[1fr_1fr]">
      <div>
        <p className={`${kicker} text-muted`}>Customer account</p>
        <h1 className="mt-3 font-editorial text-4xl leading-[1.02] sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-md text-muted">{intro}</p>
        <ul className="mt-8 grid gap-2 text-sm text-muted">{BENEFITS.map(x => <li key={x}>— {x}</li>)}</ul>
        {aside}
      </div>
      <div className="grid content-start gap-4 rounded-2xl border border-line p-6 sm:p-8">{children}</div>
    </div>
  </section>
}
