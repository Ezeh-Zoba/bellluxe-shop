'use server'

// Checkout helpers that need the server's pricing rules.
// previewQuoteAction asks the domain quote() for authoritative totals (never trusting client prices),
// so the bag, discount code and shipping shown at checkout always match what POST /api/checkout will charge.
import { quote } from '@/lib/domain/pricing'
import { getAuth } from '@/lib/services'

export type QuoteLineInput = { slug: string; color?: string; size?: string; qty: number }

export type QuotePreview =
  | { ok: true; subtotal: number; shipping: number; discount: number; discountCode?: string; creditUsed: number; total: number }
  | { ok: false; error: string; field?: string }

function cleanLines(input: unknown): QuoteLineInput[] {
  if (!Array.isArray(input)) return []
  return input.slice(0, 50).flatMap((raw): QuoteLineInput[] => {
    if (!raw || typeof raw !== 'object') return []
    const row = raw as Record<string, unknown>
    const slug = typeof row.slug === 'string' ? row.slug.slice(0, 120) : ''
    const qty = Number(row.qty)
    if (!slug || !Number.isInteger(qty) || qty < 1 || qty > 99) return []
    return [{
      slug,
      qty,
      ...(typeof row.color === 'string' && row.color ? { color: row.color.slice(0, 60) } : {}),
      ...(typeof row.size === 'string' && row.size ? { size: row.size.slice(0, 20) } : {}),
    }]
  })
}

export async function previewQuoteAction(input: { lines: QuoteLineInput[]; discountCode?: string; email?: string; useCredit?: boolean; address?: { country?: string; state?: string }; fulfilment?: 'delivery' | 'pickup' }): Promise<QuotePreview> {
  const lines = cleanLines(input?.lines)
  if (!lines.length) return { ok: false, error: 'Your bag is empty.' }
  const discountCode = typeof input.discountCode === 'string' ? input.discountCode.trim().slice(0, 40) : ''
  const typedEmail = typeof input.email === 'string' ? input.email.trim().slice(0, 254) : ''
  const session = await (await getAuth()).getSession()
  const address = {
    country: typeof input.address?.country === 'string' ? input.address.country.slice(0, 80) : undefined,
    state: typeof input.address?.state === 'string' ? input.address.state.slice(0, 80) : undefined,
  }

  const result = await quote({
    lines,
    discountCode: discountCode || undefined,
    email: typedEmail || session?.email || undefined,
    userId: session?.userId ?? null,
    address,
    fulfilment: input.fulfilment === 'pickup' ? 'pickup' : 'delivery',
    // Credit only ever applies to a signed-in account; the domain caps it at what the order costs.
    useCredit: Boolean(session && input.useCredit === true),
  })
  if (!result.ok) return result.field ? { ok: false, error: result.error, field: result.field } : { ok: false, error: result.error }
  return { ok: true, subtotal: result.subtotal, shipping: result.shipping, discount: result.discount, discountCode: result.discountCode, creditUsed: result.creditUsed ?? 0, total: result.total }
}
