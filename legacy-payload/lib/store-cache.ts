import { revalidateTag } from 'next/cache'

export function invalidateStore(...tags: (string | undefined | null)[]) {
  try {
    for (const tag of new Set(['belluxe-store', ...tags.filter((t): t is string => Boolean(t))])) {
      revalidateTag(tag, 'max')
    }
  } catch (error) {
    // The standalone Payload CLI has no Next request/cache context.
    if (!(error instanceof Error) || !error.message.includes('static generation store missing')) throw error
  }
}
