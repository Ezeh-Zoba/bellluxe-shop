'use server'

// Server action behind the mock password-reset page (/dev/reset).
import { redirect } from 'next/navigation'
import { modes } from '@/lib/services'
import { completeMockPasswordReset } from '@/lib/services/auth/mock'
import { devToolsAllowed } from '../guard'

export async function resetMockPassword(formData: FormData): Promise<void> {
  if (modes.auth !== 'mock' || !devToolsAllowed()) throw new Error('Mock sign-in is not available.')

  const token = String(formData.get('token') ?? '')
  const password = String(formData.get('password') ?? '')
  const confirm = String(formData.get('confirm') ?? '')
  const back = (error: string) => `/dev/reset?token=${encodeURIComponent(token)}&error=${encodeURIComponent(error)}`

  if (password !== confirm) redirect(back('The two passwords do not match.'))
  const result = await completeMockPasswordReset(token, password)
  if (!result.ok) redirect(back(result.error))
  redirect('/account') // completeMockPasswordReset also signed them in
}
