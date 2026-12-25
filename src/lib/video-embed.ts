// Turns a pasted video link into something the page can safely show. Client-safe (no server imports):
// the admin settings action uses it to validate, the home page uses it to render.
// Only the hosts below are ever embedded, so an admin cannot put an arbitrary page in an iframe.

/** The Belluxe film shipped with the site (public/video). Used on the home page until a different link is set in Admin > Settings. */
export const DEFAULT_HOME_VIDEO = '/video/belluxe-film.mp4'
/** Width ÷ height of that file (720 × 1280, a phone-shaped film), so its frame is the right shape before it has loaded. */
export const DEFAULT_HOME_VIDEO_RATIO = 720 / 1280

export type VideoEmbed =
  | { kind: 'iframe'; src: string; title: string; portrait: boolean; host: 'youtube' | 'vimeo' | 'instagram' }
  | { kind: 'file'; src: string }

const FILE = /\.(mp4|webm|ogv|mov|m4v)$/i
const YT_ID = /^[\w-]{11}$/
const VIMEO_ID = /^\d{5,}$/
const IG_CODE = /^[\w-]+$/

/** `null` means "not a video link we can show". */
export function parseVideoUrl(raw: string | null | undefined): VideoEmbed | null {
  const value = (raw ?? '').trim()
  if (!value) return null

  // A file served by this site (for example an upload) or any https file.
  if (value.startsWith('/')) {
    if (value.startsWith('//') || value.includes('\\')) return null
    return FILE.test(value.split(/[?#]/)[0]) ? { kind: 'file', src: value } : null
  }

  let u: URL
  try { u = new URL(value) } catch { return null }
  if (u.protocol !== 'https:') return null
  const host = u.hostname.replace(/^(www\.|m\.)/, '').toLowerCase()
  const parts = u.pathname.split('/').filter(Boolean)

  if (host === 'youtu.be' && parts[0] && YT_ID.test(parts[0])) {
    return youtube(parts[0])
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const id = parts[0] === 'watch' ? u.searchParams.get('v') : ['embed', 'shorts', 'live', 'v'].includes(parts[0] ?? '') ? parts[1] : null
    if (id && YT_ID.test(id)) return youtube(id, parts[0] === 'shorts')
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = parts.find(p => VIMEO_ID.test(p))
    if (id) {
      // Private videos carry a hash: vimeo.com/<id>/<hash>
      const hash = parts[parts.indexOf(id) + 1]
      const h = hash && /^[0-9a-f]{6,}$/i.test(hash) ? `?h=${hash}` : u.searchParams.get('h') ? `?h=${encodeURIComponent(u.searchParams.get('h')!)}` : ''
      return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}${h}`, title: 'Belluxe Studios video', portrait: false, host: 'vimeo' }
    }
  }

  if (host === 'instagram.com') {
    const i = parts.findIndex(p => ['reel', 'reels', 'p', 'tv'].includes(p))
    const code = i >= 0 ? parts[i + 1] : undefined
    if (code && IG_CODE.test(code)) {
      const kind = parts[i] === 'reels' ? 'reel' : parts[i]
      return { kind: 'iframe', src: `https://www.instagram.com/${kind}/${code}/embed`, title: 'Belluxe Studios on Instagram', portrait: true, host: 'instagram' }
    }
  }

  // A direct https video file.
  if (FILE.test(u.pathname)) return { kind: 'file', src: u.toString() }
  return null
}

function youtube(id: string, portrait = false): VideoEmbed {
  return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`, title: 'Belluxe Studios video', portrait, host: 'youtube' }
}

/** An Instagram link must point at instagram.com, so a typo does not send shoppers elsewhere. */
export function isInstagramUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && /^(www\.)?instagram\.com$/i.test(u.hostname)
  } catch { return false }
}

/** Drops tracking parameters (`?fqnt=…`, `?igsh=…`) from a profile link so it stays clean and shareable. */
export function cleanInstagramUrl(raw: string): string {
  try {
    const u = new URL(raw)
    return `https://www.instagram.com${u.pathname.replace(/\/+$/, '')}`
  } catch { return raw }
}

/** "@__belluxe" from "https://www.instagram.com/__belluxe". Falls back to the plain host. */
export function instagramHandle(raw: string | undefined): string {
  try {
    const first = new URL(raw ?? '').pathname.split('/').filter(Boolean)[0]
    return first ? `@${first}` : '@instagram'
  } catch { return '@instagram' }
}
