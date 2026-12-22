'use client'

// "Buy again": puts a past order's lines back into the bag and opens it.
// The bag lives in the storefront shell (localStorage 'belluxe-bag'), which has no public "add" API for pages
// rendered as its children, so this writes the same line shape the shell stores and then loads /cart so the
// shell reads it back. Sold-out pieces were already dropped on the server (see planReorder).
import { useState } from 'react'
import { outline, plain } from '@/components/ui'
import type { ReorderPlan } from './_lib/order-helpers'

type StoredLine = { slug: string; variant: number; size: string; qty: number }

export function ReorderButton({ plan, className = '' }: { plan: ReorderPlan; className?: string }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const none = plan.items.length === 0

  function reorder() {
    setBusy(true)
    setFailed(false)
    try {
      const raw: unknown = JSON.parse(localStorage.getItem('belluxe-bag') ?? '[]')
      const bag: StoredLine[] = Array.isArray(raw) ? raw : []
      for (const item of plan.items) {
        const match = bag.find(l => l.slug === item.slug && l.variant === item.variant && l.size === item.size)
        if (match) match.qty = Math.min(item.max, match.qty + item.qty)
        else bag.push({ slug: item.slug, variant: item.variant, size: item.size, qty: item.qty })
      }
      localStorage.setItem('belluxe-bag', JSON.stringify(bag))
      window.location.assign('/cart')
    } catch {
      setBusy(false)
      setFailed(true)
    }
  }

  return <>
    <button type="button" onClick={reorder} disabled={none || busy} className={`${outline} flex-1 px-5 sm:flex-none ${className}`}>{none ? 'Sold out' : busy ? 'Adding…' : 'Buy again'}</button>
    {none && <p className="w-full text-xs text-muted" style={plain}>These pieces are no longer available.</p>}
    {!none && plan.skipped > 0 && <p className="w-full text-xs text-muted" style={plain}>{plan.skipped} sold-out item{plan.skipped === 1 ? '' : 's'} will be skipped.</p>}
    {failed && <p role="alert" className="w-full text-xs text-danger" style={plain}>Your browser blocked saving the bag. Add the items from the shop instead.</p>}
  </>
}
