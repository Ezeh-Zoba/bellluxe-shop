// Heading block shared by the big home-page sections, so every section announces itself the same deliberate way:
// a numbered marker + hairline + eyebrow, the title, and a short brand-blue accent rule. Server-safe (no hooks).
// `inverse` is for sections that sit on a solid brand-blue background.
import type { ReactNode } from 'react'
import { heading, kicker } from '@/components/ui'

export function SectionHead({ index, eyebrow, title, id, children, inverse = false, className = '' }: {
  index?: string
  eyebrow: string
  title: ReactNode
  id?: string
  /** Supporting copy and actions under the title. */
  children?: ReactNode
  inverse?: boolean
  className?: string
}) {
  return <div className={className}>
    <p className={`${kicker} flex items-center gap-2.5 ${inverse ? 'text-on-brand/80' : 'text-muted'}`}>
      {index && <span aria-hidden="true" className={`inline-grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[11px] tracking-normal ${inverse ? 'bg-on-brand text-brand' : 'bg-brand text-on-brand'}`}>{index}</span>}
      <span aria-hidden="true" className={`h-px w-6 ${inverse ? 'bg-on-brand/50' : 'bg-brand-ink/60'}`} />
      <span>{eyebrow}</span>
    </p>
    <h2 id={id} className={`${heading} mt-3`}>{title}</h2>
    <span aria-hidden="true" className={`mt-4 block h-0.5 w-10 rounded-full ${inverse ? 'bg-on-brand/70' : 'bg-brand-ink'}`} />
    {children}
  </div>
}
