'use server'

// "Resend verification email" for the account notice. Returns a serializable result; the client toasts it
// and calls router.refresh() (no revalidatePath here, see AGENTS.md). The adapter enforces the 60-second cooldown
// and only ever acts on the signed-in user.
import { getAuth } from '@/lib/services'

export type ResendResult = { ok: true; alreadyVerified?: boolean } | { ok: false; error: string }

export async function resendVerificationAction(): Promise<ResendResult> {
  try {
    return await (await getAuth()).sendVerificationEmail()
  } catch (err) {
    console.error('[verify-email] resend failed', err)
    return { ok: false, error: 'We could not send the email right now. Please try again in a moment.' }
  }
}
