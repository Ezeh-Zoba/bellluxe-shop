// Allow-list HTML sanitiser for admin-authored newsletter bodies, plus an HTML -> plain text converter.
//
// The body is "simple HTML" written by a trusted admin, but it ends up in thousands of inboxes, so we
// still rebuild every tag from an allow-list: unknown tags are dropped, only safe attributes survive,
// URLs are limited to http(s)/mailto/tel, and any stray "<" is escaped so no markup can sneak through.
import { escapeHtml } from './format'

const ALLOWED_TAGS = new Set([
  'a', 'b', 'strong', 'i', 'em', 'u', 's', 'small', 'sub', 'sup', 'p', 'br', 'hr', 'span', 'div', 'blockquote',
  'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'img', 'table', 'thead', 'tbody', 'tr', 'td', 'th',
])
const VOID_TAGS = new Set(['br', 'hr', 'img'])
const ALLOWED_ATTRS: Record<string, string[]> = {
  a: ['href', 'title', 'target'],
  img: ['src', 'alt', 'width', 'height'],
  td: ['colspan', 'rowspan', 'align', 'valign', 'width'],
  th: ['colspan', 'rowspan', 'align', 'valign', 'width'],
  table: ['width', 'align', 'cellpadding', 'cellspacing', 'border', 'role'],
}
const GLOBAL_ATTRS = ['style', 'align']
const ALLOWED_CSS = new Set([
  'color', 'background', 'background-color', 'font-size', 'font-weight', 'font-style', 'font-family', 'text-align',
  'text-decoration', 'text-transform', 'letter-spacing', 'line-height', 'vertical-align', 'display', 'margin', 'margin-top',
  'margin-bottom', 'margin-left', 'margin-right', 'padding', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
  'border', 'border-top', 'border-bottom', 'border-left', 'border-right', 'border-radius', 'border-collapse', 'width',
  'max-width', 'height', 'word-break',
])
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|noscript|template|svg|math|form|textarea|select|button)\b[\s\S]*?<\/\1\s*>/gi

// A complete, well-formed tag: name, then attributes whose quoted values may contain ">".
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y
const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

const decodeBasic = (v: string): string =>
  v.replace(/&(amp|lt|gt|quot|#39|#x27);/gi, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" })[e.toLowerCase()] ?? '')

const SAFE_SCHEME = /^(https?:\/\/|mailto:|tel:)/i

/** Returns a safe absolute http(s)/mailto/tel URL or null. Rejects tricks like "java\nscript:". */
export function safeUrl(raw: string): string | null {
  const url = decodeBasic(String(raw ?? '')).trim()
  if (!url) return null
  const probe = url.replace(/[\u0000-\u0020\u007f-\u009f]+/g, '')
  return SAFE_SCHEME.test(url) && SAFE_SCHEME.test(probe) ? url : null
}

function cleanStyle(style: string): string {
  const kept: string[] = []
  for (const decl of decodeBasic(style).split(';')) {
    const i = decl.indexOf(':')
    if (i < 1) continue
    const prop = decl.slice(0, i).trim().toLowerCase()
    const value = decl.slice(i + 1).trim()
    if (!ALLOWED_CSS.has(prop) || !value) continue
    if (/url\s*\(|expression|javascript:|@import|behavior|binding|[<>\\]/i.test(value)) continue
    kept.push(`${prop}:${value}`)
  }
  return kept.join(';')
}

export function sanitizeEmailHtml(input: string): string {
  const source = String(input ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(DROP_WITH_CONTENT, '')
  let out = ''
  let i = 0
  while (i < source.length) {
    const lt = source.indexOf('<', i)
    if (lt === -1) {
      out += source.slice(i)
      break
    }
    out += source.slice(i, lt)
    TAG.lastIndex = lt
    const m = TAG.exec(source)
    if (!m) {
      out += '&lt;' // not a well-formed tag: show it as text, never as markup
      i = lt + 1
      continue
    }
    i = lt + m[0].length
    const [, closing, rawName, rawAttrs] = m
    const name = rawName.toLowerCase()
    if (!ALLOWED_TAGS.has(name)) continue // drop the tag, keep its text content
    if (closing) {
      if (!VOID_TAGS.has(name)) out += `</${name}>`
      continue
    }
    const allowed = new Set([...(ALLOWED_ATTRS[name] ?? []), ...GLOBAL_ATTRS])
    let attrs = ''
    for (const a of rawAttrs.matchAll(ATTR)) {
      const attr = a[1].toLowerCase()
      if (!allowed.has(attr)) continue
      const value = a[2] ?? a[3] ?? a[4] ?? ''
      if (attr === 'href' || attr === 'src') {
        const url = safeUrl(value)
        if (!url) continue
        attrs += ` ${attr}="${escapeHtml(url)}"`
      } else if (attr === 'style') {
        const css = cleanStyle(value)
        if (css) attrs += ` style="${escapeHtml(css)}"`
      } else if (attr === 'target') {
        attrs += ' target="_blank"'
      } else {
        attrs += ` ${attr}="${escapeHtml(decodeBasic(value))}"`
      }
    }
    if (name === 'a') attrs += ' rel="noopener noreferrer"'
    if (name === 'img' && !/ alt=/.test(attrs)) attrs += ' alt=""'
    out += `<${name}${attrs}${VOID_TAGS.has(name) ? ' /' : ''}>`
  }
  return out
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"' }

export function decodeEntities(v: string): string {
  return v
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => safeFromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => safeFromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n: string) => NAMED[n.toLowerCase()] ?? m)
}

function safeFromCodePoint(cp: number): string {
  try {
    return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''
  } catch {
    return ''
  }
}

/** Convert (already sanitised) email HTML into readable plain text. */
export function htmlToText(html: string): string {
  const text = String(html ?? '')
    .replace(DROP_WITH_CONTENT, '')
    .replace(/<a\b[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi, (_m, d: string, s: string, label: string) => {
      const href = decodeEntities(d ?? s ?? '')
      const inner = label.replace(/<[^>]+>/g, '').trim()
      return inner && inner !== href ? `${inner} (${href})` : href
    })
    .replace(/<img\b[^>]*?alt\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi, (_m, d: string, s: string) => (d ?? s ?? '').trim())
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|h[1-6]|ul|ol|blockquote|table|tr)>/gi, '\n\n')
    .replace(/<\/(td|th)>/gi, '  ')
    .replace(/<hr\b[^>]*>/gi, '\n----\n')
    .replace(/<[^>]+>/g, '')
  return decodeEntities(text)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
