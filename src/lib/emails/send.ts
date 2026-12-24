// Render a template and hand it to the Mail adapter (mock outbox now, Mailtrap when MAIL_MODE=live).
// Server-only. Business code should call trySendEmail() so a mail outage never breaks an order.
import { getDb, getMail } from '@/lib/services'
import type { EmailKind } from '@/lib/types'
import { isValidEmail, normalizeEmail } from '@/lib/domain/util'
import { render, type EmailData } from './templates'

/** Render and send one email. Throws on an invalid recipient, a render error, or a provider error. */
export async function sendEmail(kind: EmailKind, to: string, data: EmailData = {}): Promise<void> {
  const recipient = normalizeEmail(to)
  // isValidEmail also guarantees there is no CR/LF in the address (header injection).
  if (!isValidEmail(recipient)) throw new Error(`sendEmail(${kind}): invalid recipient`)

  let enriched = data
  const needSupport = typeof data.supportEmail !== 'string' || !data.supportEmail
  const needInstagram = typeof data.instagramUrl !== 'string' || !data.instagramUrl
  if (needSupport || needInstagram) {
    try {
      const settings = await (await getDb()).getSettings()
      enriched = { ...data }
      if (needSupport && settings?.supportEmail && isValidEmail(normalizeEmail(settings.supportEmail))) enriched.supportEmail = settings.supportEmail.trim()
      if (needInstagram && settings?.instagramUrl) enriched.instagramUrl = settings.instagramUrl.trim()
    } catch {
      // settings are only used for the footer; never block an email on them
    }
  }

  const { subject, html, text } = render(kind, enriched)
  await (await getMail()).send({ to: recipient, subject, html, text, kind })
}

/** Like sendEmail but never throws: logs and returns false on failure. Safe inside payment/order flows. */
export async function trySendEmail(kind: EmailKind, to: string, data: EmailData = {}): Promise<boolean> {
  try {
    await sendEmail(kind, to, data)
    return true
  } catch (e) {
    console.error(`[email] ${kind} to ${maskEmail(to)} failed: ${e instanceof Error ? e.message : String(e)}`)
    return false
  }
}

/** a***@example.com: keeps logs useful without writing full addresses. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = String(email).split('@')
  return `${local.slice(0, 1)}***@${domain}`
}
