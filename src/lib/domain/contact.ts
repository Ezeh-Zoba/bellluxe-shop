// Contact form: validate, save a ContactMessage (the admin inbox), and email settings.supportEmail.
// No auto-reply goes to the sender (it would let anyone make us email an arbitrary address).
import { getDb } from '@/lib/services'
import { trySendEmail } from '@/lib/emails/send'
import type { ContactMessage } from '@/lib/types'
import { defer } from './defer'
import { cleanText, validateEmailField, validateName, type FieldErrors } from './validation'
import { errorMessage, isRecord, isValidEmail, newId, normalizeEmail, nowIso, stripUndefined } from './util'

export const CONTACT_MESSAGE_MIN = 10
export const CONTACT_MESSAGE_MAX = 2000
const SUBJECT_MAX = 120

export type ContactInput = { name: string; email: string; subject?: string; message: string; website?: string }
export type ContactResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }

/** Keeps line breaks (unlike cleanText), strips control characters, collapses runs of blank lines. */
function cleanMessage(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function submitContact(input: ContactInput): Promise<ContactResult> {
  const raw: Record<string, unknown> = isRecord(input) ? input : {}
  // Honeypot: real visitors never see this field. Report success, store and send nothing.
  if (typeof raw.website === 'string' && raw.website.trim() !== '') return { ok: true }

  const errors: FieldErrors = {}
  const name = validateName(errors, raw.name)
  const email = validateEmailField(errors, raw.email)

  let subject: string | undefined
  if (raw.subject !== undefined && raw.subject !== null && raw.subject !== '') {
    const s = typeof raw.subject === 'string' ? cleanText(raw.subject) : ''
    if (typeof raw.subject !== 'string') errors.subject = 'Subject is not valid.'
    else if (s.length > SUBJECT_MAX) errors.subject = `Subject must be ${SUBJECT_MAX} characters or fewer.`
    else if (s) subject = s
  }

  const message = cleanMessage(raw.message)
  if (!message) errors.message = 'Message is required.'
  else if (message.length < CONTACT_MESSAGE_MIN) errors.message = `Message is too short (at least ${CONTACT_MESSAGE_MIN} characters).`
  else if (message.length > CONTACT_MESSAGE_MAX) errors.message = `Message must be ${CONTACT_MESSAGE_MAX} characters or fewer.`

  const failed = Object.keys(errors)
  if (failed.length > 0) {
    const only = failed.length === 1 ? errors[failed[0]] : null
    return { ok: false, error: only ?? 'Please check the highlighted fields and try again.', fieldErrors: errors }
  }

  try {
    const db = await getDb()
    const saved: ContactMessage = await db.saveMessage(
      stripUndefined({ id: newId('msg'), name, email, subject, message, read: false, createdAt: nowIso() }),
    )
    const to = normalizeEmail((await db.getSettings()).supportEmail)
    if (!isValidEmail(to)) {
      console.warn('[contact] message saved but not emailed: settings.supportEmail is not a valid email')
    } else {
      await defer(`contact:${saved.id}`, () =>
        trySendEmail('contact-message', to, { name, email, subject, message, messageId: saved.id }),
      )
    }
    return { ok: true }
  } catch (e) {
    console.error(`[contact] could not save message: ${errorMessage(e)}`)
    return { ok: false, error: 'We could not send your message right now. Please try again in a moment.' }
  }
}
