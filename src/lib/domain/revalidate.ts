// Safe wrapper around revalidatePath for the places stock/availability change (payment confirmed, refund).
// Throws nothing: outside a Next request scope (scripts, tests) revalidation simply does not apply.
import { revalidatePath } from 'next/cache'

export function revalidateStorefront(): void {
  try {
    revalidatePath('/', 'layout')
  } catch {
    // not in a request scope
  }
}
