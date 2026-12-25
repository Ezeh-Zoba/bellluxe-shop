// The part of "send me a verification email" that is the same in the mock and the live adapter:
// find the signed-in user, skip when already verified, enforce the resend cooldown, build the link
// (adapter specific), send the `verify` email and remember when it went out.
// Not a security boundary on its own: it only ever acts on the account of the current session.
import type { Session, User } from '../../types'
import { sendEmail } from '../../emails/send'
import { getDb } from '../index'
import { resendWaitSeconds } from './verify-token'

export type VerificationResult = { ok: true; alreadyVerified?: boolean } | { ok: false; error: string }

export async function sendVerificationFor(
  session: Session | null,
  makeLink: (user: User) => Promise<string>,
): Promise<VerificationResult> {
  if (!session) return { ok: false, error: 'Please sign in again.' }
  const db = await getDb()
  const user = await db.getUser(session.userId)
  if (!user) return { ok: false, error: 'Please sign in again.' }
  if (user.emailVerified) return { ok: true, alreadyVerified: true }

  const wait = resendWaitSeconds(user.verificationSentAt)
  if (wait > 0) return { ok: false, error: `We just sent one. Please wait ${wait} second${wait === 1 ? '' : 's'} before asking for another.` }

  // Stamp first so two quick clicks cannot both send; put the old value back if sending fails.
  await db.saveUser({ ...user, verificationSentAt: new Date().toISOString() })
  try {
    const link = await makeLink(user)
    await sendEmail('verify', user.email, { name: user.name, verifyUrl: link })
    return { ok: true }
  } catch (err) {
    console.error('[verify-email] could not send the verification email', err)
    await db.saveUser(user).catch(() => {}) // the document as it was, without the new stamp
    return { ok: false, error: 'We could not send the email right now. Please try again in a moment.' }
  }
}
