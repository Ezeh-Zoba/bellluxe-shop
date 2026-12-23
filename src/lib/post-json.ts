// One way to call the app's own /api routes from a client component, so a network drop, a timeout or a server error
// always comes back as the same `{ ok: false, error }` shape instead of five different try/catch blocks.
// Client-safe (plain fetch). Never throws.

export type PostJsonResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status: number; fieldErrors?: Record<string, string> }

export const NETWORK_ERROR = 'Could not reach the server. Check your connection and try again.'

/**
 * POSTs JSON and parses the reply. Reads `error` (or `message`) and `fieldErrors` from a failed JSON body.
 * `fallbackError` is what the user sees when the server gives no usable message (never raw server text).
 */
export async function postJson<T = Record<string, unknown>>(
  url: string,
  body: unknown,
  opts: { timeoutMs?: number; fallbackError?: string; method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE' } = {},
): Promise<PostJsonResult<T>> {
  const { timeoutMs = 20000, fallbackError = 'Something went wrong. Please try again.', method = 'POST' } = opts
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', signal: ctl.signal })
    let json: unknown = null
    try { json = await res.json() } catch { /* empty or non-JSON body */ }
    const obj = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
    if (res.ok) return { ok: true, data: json as T, status: res.status }
    const text = typeof obj.error === 'string' ? obj.error : typeof obj.message === 'string' ? obj.message : ''
    const fieldErrors = obj.fieldErrors && typeof obj.fieldErrors === 'object' ? (obj.fieldErrors as Record<string, string>) : undefined
    return { ok: false, error: text && text.length < 200 ? text : fallbackError, status: res.status, fieldErrors }
  } catch {
    return { ok: false, error: NETWORK_ERROR, status: 0 }
  } finally {
    clearTimeout(timer)
  }
}
