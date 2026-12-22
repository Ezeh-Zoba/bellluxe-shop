// Post-login redirects must stay on this site. Only same-origin relative paths pass.

const AUTH_PATH = /^\/(login|signup|forgot-password)(?:[/?#]|$)/

/** Returns a safe relative path for `?next=`, or `fallback` for anything suspicious. */
export function safeNext(raw: unknown, fallback = '/account'): string {
  if (typeof raw !== 'string') return fallback
  const value = raw.trim()
  // Must be a plain path: no protocol-relative (//host), no backslash tricks, no control characters.
  if (!value.startsWith('/') || value.startsWith('//') || value.length > 512 || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback
  try {
    const url = new URL(value, 'http://belluxe.invalid')
    if (url.origin !== 'http://belluxe.invalid') return fallback
    const path = `${url.pathname}${url.search}${url.hash}`
    // Normalisation can turn "/.//evil.com" into "//evil.com"; re-check the result.
    if (!path.startsWith('/') || path.startsWith('//') || AUTH_PATH.test(path)) return fallback
    return path
  } catch {
    return fallback
  }
}
