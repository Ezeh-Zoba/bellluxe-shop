'use client'

// Two small hooks that give every storefront form the same loading and feedback behaviour.
//
// useSubmit()      for handlers that call a server action (or any async function) directly:
//                    const { run, pending } = useSubmit()
//                    run(() => removeAddressAction(id), { success: 'Address removed', refresh: true })
// useFormToast()   for forms built on useActionState. It watches the returned FormState and shows one toast per result:
//                    const [state, action, pending] = useActionState(saveProfileAction, null)
//                    useFormToast(state, { success: 'Profile saved' })
//
// Server actions keep returning their existing FormState shape; nothing on the server changes.
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useToast } from './toast'

type Result = { ok?: boolean; message?: string; error?: string; fieldErrors?: Record<string, string> } | null | undefined

export const GENERIC_ERROR = 'Something went wrong. Please try again.'
export const OFFLINE_ERROR = 'Could not reach the server. Check your connection and try again.'

export function useSubmit() {
  const router = useRouter()
  const toast = useToast()
  const [pending, setPending] = useState(false)

  /**
   * Runs `call`, tracks `pending`, and toasts the outcome. Field errors are left to the form (shown inline), so a result
   * that has `fieldErrors` does not also toast. A thrown error becomes a generic error toast and resolves to `null`.
   */
  async function run<R extends Result>(call: () => Promise<R>, opts: { success?: string | ((r: NonNullable<R>) => string | undefined); error?: string; refresh?: boolean } = {}): Promise<R | null> {
    setPending(true)
    try {
      const r = await call()
      if (r?.ok) {
        const msg = typeof opts.success === 'function' ? opts.success(r as NonNullable<R>) : opts.success ?? r.message
        if (msg) toast.success(msg)
        if (opts.refresh) router.refresh()
      } else if (r && !r.fieldErrors) {
        toast.error(opts.error ?? r.error ?? GENERIC_ERROR)
      }
      return r
    } catch {
      toast.error(opts.error ?? OFFLINE_ERROR)
      return null
    } finally {
      setPending(false)
    }
  }
  return { run, pending }
}

/**
 * Toasts the result of a `useActionState` form. `message` (or `opts.success`) becomes a success toast when `ok`;
 * `error` becomes an error toast. The inline message the form already shows is untouched. Pass `skip` to turn it off
 * for results that are handled elsewhere (for example a redirect that shows a flash toast instead).
 */
export function useFormToast(state: Result, opts: { success?: string; skip?: boolean } = {}) {
  const toast = useToast()
  const seen = useRef<Result>(null)
  useEffect(() => {
    if (!state || state === seen.current || opts.skip) return
    seen.current = state
    if (state.error) toast.error(state.error)
    else if (state.ok) { const msg = state.message ?? opts.success; if (msg) toast.success(msg) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `opts` is a fresh object each render; only a new `state` should toast.
  }, [state])
}
