// Mock email verification: the link in the `verify` email (see /dev/outbox) lands here. It checks the signed
// token, marks the account verified and sends the visitor to their account, like Firebase's hosted page does live.
import { notFound } from 'next/navigation'
import { modes } from '@/lib/services'
import { completeMockEmailVerification } from '@/lib/services/auth/mock'
import { devToolsAllowed } from '../guard'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (modes.auth !== 'mock' || !devToolsAllowed()) notFound()
  const token = new URL(request.url).searchParams.get('token') ?? ''
  const result = await completeMockEmailVerification(token)
  return new Response(null, { status: 303, headers: { Location: result.ok ? '/account' : '/account?verify=invalid', 'Cache-Control': 'no-store' } })
}
