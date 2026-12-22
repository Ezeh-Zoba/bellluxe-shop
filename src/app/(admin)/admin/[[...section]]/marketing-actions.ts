'use server'

// Admin mutations for marketing: newsletters, subscribers and discount codes.
// Same rules as actions.ts: re-check the admin session, validate and allow-list every field, return a small result.
import { getDb, getMail } from '@/lib/services'
import { sendNewsletter, subscribe } from '@/lib/domain/newsletter'
import type { Discount, Newsletter, Product } from '@/lib/types'
import { requireAdminSession } from '../../_lib/guard'
import { buildBody, htmlToText, wrapTest } from '../../_lib/newsletter-html'
import { type ActionResult, type NlBlock } from '../../_lib/shared'
import { Check, clean, fail, failMsg, isRecord } from '../../_lib/validate'

const firstError = (c: Check) => Object.values(c.errors)[0] ?? 'Check the value and try again.'

/* ============================== newsletters ============================== */
function parseBlocks(c: Check, raw: unknown): NlBlock[] {
  if (!Array.isArray(raw)) { c.fail('blocks', 'The email has no content.'); return [] }
  if (raw.length > 60) c.fail('blocks', 'Use at most 60 blocks in one email.')
  const out: NlBlock[] = []
  raw.slice(0, 60).forEach((r, i) => {
    const b = isRecord(r) ? r : {}
    const id = typeof b.id === 'number' && Number.isFinite(b.id) ? Math.trunc(b.id) : i + 1
    const k = `blocks.${i}`
    switch (b.type) {
      case 'heading': out.push({ id, type: 'heading', text: c.str(`${k}.text`, b.text, { label: 'Heading', max: 200 }) }); break
      case 'text': out.push({ id, type: 'text', text: c.str(`${k}.text`, b.text, { label: 'Text', max: 5000 }) }); break
      case 'image': out.push({ id, type: 'image', src: c.url(`${k}.src`, b.src, { label: 'Image link' }), alt: c.str(`${k}.alt`, b.alt, { label: 'Alt text', max: 200 }), caption: c.str(`${k}.caption`, b.caption, { label: 'Caption', max: 200 }) }); break
      case 'product': out.push({ id, type: 'product', slug: c.str(`${k}.slug`, b.slug, { label: 'Product', max: 100, required: true }) }); break
      case 'button': out.push({ id, type: 'button', label: c.str(`${k}.label`, b.label, { label: 'Button label', max: 60, required: true }), url: c.url(`${k}.url`, b.url, { label: 'Button link', required: true }) }); break
      case 'divider': out.push({ id, type: 'divider' }); break
      default: c.fail(k, 'Unknown block type.')
    }
  })
  return out
}

/** Create or update a draft. Product blocks are resolved from the catalogue here, so prices are never client-supplied. */
export async function saveNewsletterAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  await requireAdminSession()
  const c = new Check()
  const v = isRecord(input) ? input : {}
  const subject = c.str('subject', v.subject, { label: 'Subject', max: 150 })
  const preview = c.str('preview', v.preview, { label: 'Preview text', max: 200 })
  const blocks = parseBlocks(c, v.blocks)
  const rawId = v.id == null || v.id === '' ? null : c.str('id', v.id, { label: 'Newsletter', max: 80 })
  if (!c.ok) return fail(c.errors)
  try {
    const db = await getDb()
    const existing = rawId ? (await db.listNewsletters()).find(n => n.id === rawId) : undefined
    if (rawId && !existing) return failMsg('That draft no longer exists. Start a new one.')
    if (existing && existing.status === 'sent') return failMsg('A sent newsletter cannot be edited. Duplicate it into a new draft instead.')
    const products = new Map<string, Product>((await db.listProducts()).map(p => [p.slug, p]))
    const id = existing?.id ?? `nl_${crypto.randomUUID().slice(0, 8)}`
    const saved: Newsletter = clean({
      id, subject, preview: preview || undefined, body: buildBody(blocks, products), status: 'draft' as const,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    })
    await db.saveNewsletter(saved)
    return { ok: true, id }
  } catch {
    return failMsg('Could not save the draft. Please try again.')
  }
}

/** Deletes a draft. A sent newsletter is a record of what customers received, so it can never be deleted. */
export async function deleteNewsletterAction(id: unknown): Promise<ActionResult> {
  await requireAdminSession()
  const c = new Check()
  const nid = c.str('id', id, { label: 'Newsletter', max: 80, required: true })
  if (!c.ok) return failMsg(firstError(c))
  try {
    const db = await getDb()
    const nl = (await db.listNewsletters()).find(n => n.id === nid)
    if (!nl) return { ok: true } // already gone
    if (nl.status !== 'draft') return failMsg('A sent newsletter cannot be deleted. Only drafts can.')
    await db.deleteNewsletter(nid)
    return { ok: true }
  } catch {
    return failMsg('Could not delete the draft. Please try again.')
  }
}

/** Sends a saved draft to every active subscriber through the domain layer (which marks it sent and records the count). */
export async function sendNewsletterAction(id: unknown): Promise<ActionResult<{ recipients: number }>> {
  await requireAdminSession()
  const c = new Check()
  const nid = c.str('id', id, { label: 'Newsletter', max: 80, required: true })
  if (!c.ok) return failMsg(firstError(c))
  try {
    const db = await getDb()
    const nl = (await db.listNewsletters()).find(n => n.id === nid)
    if (!nl) return failMsg('That newsletter no longer exists. Refresh the page.')
    if (nl.status === 'sent') return failMsg('This newsletter has already been sent.')
    if (!nl.subject.trim()) return failMsg('Add a subject line before sending.')
    if (!nl.body.replace(/<!--[\s\S]*?-->/g, '').trim()) return failMsg('Add some content before sending.')
    if ((await db.listSubscribers()).every(s => s.unsubscribed)) return failMsg('There are no active subscribers to send to yet.')
    const res = await sendNewsletter(nid)
    if (!res.ok) return failMsg(res.error)
    return { ok: true, recipients: res.recipients }
  } catch {
    return failMsg('Sending did not finish. Check the newsletter status before trying again.')
  }
}

/** Emails a saved draft to the signed-in admin only, so a test can never reach customers. */
export async function sendTestNewsletterAction(id: unknown): Promise<ActionResult<{ to: string }>> {
  const admin = await requireAdminSession()
  const c = new Check()
  const nid = c.str('id', id, { label: 'Newsletter', max: 80, required: true })
  if (!c.ok) return failMsg(firstError(c))
  try {
    const nl = (await (await getDb()).listNewsletters()).find(n => n.id === nid)
    if (!nl) return failMsg('Save the draft first, then send a test.')
    const subject = nl.subject.trim() || '(no subject)'
    await (await getMail()).send({ to: admin.email, subject: `[Test] ${subject}`, html: wrapTest(subject, nl.body), text: htmlToText(nl.body), kind: 'newsletter' })
    return { ok: true, to: admin.email }
  } catch {
    return failMsg('Could not send the test email. Please try again.')
  }
}

/* ============================== subscribers ============================== */
/** Adds a subscriber through the same domain function the storefront uses, so they also get the welcome email and code. */
export async function addSubscriberAction(email: unknown): Promise<ActionResult<{ already?: boolean }>> {
  await requireAdminSession()
  const c = new Check()
  const e = c.email('email', email, { label: 'Email', required: true })
  if (!c.ok) return failMsg(firstError(c))
  try {
    const res = await subscribe({ email: e, source: 'admin' })
    if (!res.ok) return failMsg(res.error)
    return { ok: true, already: res.already } // the discount code is emailed to the subscriber only
  } catch {
    return failMsg('Could not add the subscriber. Please try again.')
  }
}

export async function setSubscriberStatusAction(email: unknown, unsubscribed: unknown): Promise<ActionResult> {
  await requireAdminSession()
  const c = new Check()
  const e = c.email('email', email, { label: 'Email', required: true })
  if (!c.ok) return failMsg(firstError(c))
  try {
    const db = await getDb()
    const s = await db.getSubscriber(e)
    if (!s) return failMsg('That subscriber no longer exists. Refresh the page.')
    await db.saveSubscriber({ ...s, unsubscribed: unsubscribed === true })
    return { ok: true }
  } catch {
    return failMsg('Could not update the subscriber. Please try again.')
  }
}

/* ============================== contact messages ============================== */
/** Marks a message read or unread. Messages are only ever read by admin pages and changed by this admin-only action. */
export async function setMessageReadAction(id: unknown, read: unknown): Promise<ActionResult> {
  await requireAdminSession()
  const c = new Check()
  const mid = c.str('id', id, { label: 'Message', max: 80, required: true })
  if (!c.ok) return failMsg(firstError(c))
  try {
    const db = await getDb()
    const m = (await db.listMessages()).find(x => x.id === mid)
    if (!m) return failMsg('That message no longer exists. Refresh the page.')
    if (m.read !== (read === true)) await db.saveMessage({ ...m, read: read === true })
    return { ok: true }
  } catch {
    return failMsg('Could not update the message. Please try again.')
  }
}

export async function markAllMessagesReadAction(): Promise<ActionResult<{ count: number }>> {
  await requireAdminSession()
  try {
    const db = await getDb()
    const unread = (await db.listMessages()).filter(m => !m.read)
    for (const m of unread) await db.saveMessage({ ...m, read: true })
    return { ok: true, count: unread.length }
  } catch {
    return failMsg('Could not update the messages. Please try again.')
  }
}

/* ============================== discount codes ============================== */
export async function createDiscountAction(input: unknown): Promise<ActionResult<{ code: string }>> {
  await requireAdminSession()
  const c = new Check()
  const v = isRecord(input) ? input : {}
  const code = c.str('code', v.code, { label: 'Code', max: 24, required: true }).toUpperCase().replace(/\s+/g, '')
  if (code && !/^[A-Z0-9][A-Z0-9-]{2,23}$/.test(code)) c.fail('code', 'Use 3 to 24 letters, numbers or dashes.')
  const type = c.oneOf('type', v.type, ['percent', 'fixed'] as const, 'discount type')
  const value = type === 'percent'
    ? c.whole('value', v.value, { label: 'Percentage', min: 1, max: 100, required: true })
    : c.whole('value', v.value, { label: 'Amount', min: 1, max: 10_000_000, required: true })
  const email = c.email('email', v.email, { label: 'Email' })
  let expiresAt: string | undefined
  const on = c.str('expiresOn', v.expiresOn, { label: 'Expiry date', max: 10 })
  if (on) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on))) c.fail('expiresOn', 'Choose a valid date.')
    else {
      expiresAt = new Date(`${on}T23:59:59+01:00`).toISOString() // end of that day in Lagos
      if (Date.parse(expiresAt) <= Date.now()) c.fail('expiresOn', 'Choose a date in the future.')
    }
  }
  if (!c.ok || !type || value === null) return fail(c.errors)
  try {
    const db = await getDb()
    if (await db.getDiscount(code)) return fail({ code: 'That code already exists. Choose another.' })
    const discount: Discount = clean({
      code, type, value, email: email || undefined, singleUse: c.bool(v.singleUse), firstOrderOnly: c.bool(v.firstOrderOnly),
      redeemed: false, expiresAt, source: 'manual' as const,
    })
    await db.saveDiscount(discount)
    return { ok: true, code }
  } catch {
    return failMsg('Could not create the code. Please try again.')
  }
}
