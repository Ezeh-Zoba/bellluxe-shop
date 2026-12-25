// Per-IP rate limit for storefront server actions (sign-in, sign-up, forgot password).
// Returns the FormState the forms already render as a page-level error, or null when the caller may go on.
import { headers } from 'next/headers'
import { clientIp, envLimit, rateLimit } from '@/lib/domain/rate-limit'
import type { FormState } from './form-state'

export const TOO_MANY_ATTEMPTS = 'Too many attempts. Please wait a few minutes and try again.'

export async function limitActionByIp(
  scope: string,
  envName: string,
  fallback: number,
  windowMs: number,
  values?: Record<string, string>,
): Promise<FormState> {
  const ip = clientIp(await headers())
  const result = await rateLimit(`${scope}:${ip}`, envLimit(envName, fallback), windowMs)
  return result.ok ? null : { error: TOO_MANY_ATTEMPTS, values }
}
