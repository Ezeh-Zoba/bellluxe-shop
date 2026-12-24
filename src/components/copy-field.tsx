// A code, id or number on ONE line with a copy icon beside it, so it reads at a glance on a phone.
// The value never wraps (it scrolls sideways in the rare case it is longer than the box).
import { plain } from '@/components/ui'
import CopyButton from './copy-button'

export default function CopyField({ value, label, hint, ariaLabel, long = false, tone = 'panel', className = '' }: {
  value: string
  /** Small caption above the value, e.g. "Tracking with GIG Logistics". */
  label?: string
  /** Small line under the value, e.g. "5% off · expires 3 Jan". */
  hint?: string
  ariaLabel: string
  /** For long values (links): one line with an ellipsis instead of sideways scrolling. */
  long?: boolean
  tone?: 'panel' | 'paper' | 'brand'
  className?: string
}) {
  const box = tone === 'brand' ? 'border border-dashed border-paper/50 bg-paper/10 text-on-brand' : tone === 'paper' ? 'border border-line bg-paper' : 'bg-panel'
  const btn = tone === 'brand' ? 'hover:bg-paper/15' : 'hover:bg-line/60'
  return <div className={`flex min-w-0 items-center gap-1 rounded-xl py-1 pl-3.5 pr-1 ${box} ${className}`}>
    <div className="min-w-0 flex-1 py-1" style={plain}>
      {label && <p className={`text-[11px] leading-tight ${tone === 'brand' ? 'opacity-75' : 'text-muted'}`}>{label}</p>}
      <p className={`whitespace-nowrap text-[15px] leading-snug tabular-nums ${long ? 'truncate text-[13px] tracking-normal' : 'overflow-x-auto tracking-[.04em] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'}`} style={{ fontFamily: 'var(--font-sans)', fontWeight: long ? 600 : 700 }} title={value}>{value}</p>
      {hint && <p className={`text-[11px] leading-tight ${tone === 'brand' ? 'opacity-75' : 'text-muted'}`}>{hint}</p>}
    </div>
    <CopyButton icon value={value} ariaLabel={ariaLabel} className={btn} />
  </div>
}
