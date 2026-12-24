'use client'

// "Buy again": puts a past order's lines back into the bag and opens it.
// The bag lives in the storefront shell (localStorage 'belluxe-bag'), which has no public "add" API for pages
// rendered as its children, so this writes the same line shape the shell stores and then loads /cart so the
// shell reads it back. Sold-out pieces were already dropped on the server (see planReorder).
import { useState } from 'react'
import { SubmitButton } from '@/components/spinner'
import { flash, useToast } from '@/components/toast'
import { outline, plain } from '@/components/ui'
import type { ReorderPlan } from './_lib/order-helpers'

type StoredLine = { slug: string; variant: number; size: string; qty: number }

export function ReorderButton({ plan, className = '' }: { plan: ReorderPlan; className?: string }) {
  const toast = useToast()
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
      // The bag page loads next, so the message goes through the flash cookie and shows once there. That page is the bag itself.
      const count = plan.items.reduce((sum, i) => sum + i.qty, 0)
      const added = `Added ${count} item${count === 1 ? '' : 's'} to your bag.`
      if (plan.skipped > 0) flash(`${added} Some items are no longer available.`, 'info')
      else flash(added, 'ok')
      window.location.assign('/cart')
    } catch {
      setBusy(false)
      setFailed(true)
      toast.error('Could not add these items to your bag. Add them from the shop instead.')
    }
  }

  return <>
    <SubmitButton type="button" onClick={reorder} pending={busy} pendingLabel="Adding…" disabled={none} className={`${outline} flex-1 px-3 min-[380px]:px-5 sm:flex-none ${className}`}>{none ? 'Sold out' : 'Buy again'}</SubmitButton>
    {none && <p className="w-full text-xs text-muted" style={plain}>These pieces are no longer available.</p>}
    {!none && plan.skipped > 0 && <p className="w-full text-xs text-muted" style={plain}>{plan.skipped} sold-out item{plan.skipped === 1 ? '' : 's'} will be skipped.</p>}
    {failed && <p role="alert" className="w-full text-xs text-danger" style={plain}>Your browser blocked saving the bag. Add the items from the shop instead.</p>}
  </>
}
