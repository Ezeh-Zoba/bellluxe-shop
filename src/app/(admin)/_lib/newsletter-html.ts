// Server-only. Turns the newsletter editor's blocks into simple, inline-styled email HTML and back.
// The blocks are stored inside the body as a base64 HTML comment, so a saved draft reopens exactly as it was.
import type { Product } from '@/lib/types'
import { money, type NlBlock } from './shared'

const FONT = "Georgia,'Times New Roman',serif"
const MARK = 'bl-blocks:'

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

const encodeBlocks = (blocks: NlBlock[]) => `<!--${MARK}${Buffer.from(JSON.stringify(blocks), 'utf8').toString('base64url')}-->`

/** Blocks saved by this editor, or null for a body written elsewhere. */
export function decodeBlocks(body: string): NlBlock[] | null {
  const m = new RegExp(`<!--${MARK}([A-Za-z0-9_-]+)-->`).exec(body)
  if (!m) return null
  try {
    const v = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'))
    return Array.isArray(v) ? (v as NlBlock[]) : null
  } catch { return null }
}

export function htmlToText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h[1-6]|div|li|tr)>/gi, '\n\n').replace(/<hr\s*\/?>/gi, '\n---\n')
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** For a body that was not made with the block editor: keep the words so it can still be edited. */
export const fallbackBlocks = (body: string): NlBlock[] => {
  const text = htmlToText(body)
  return text ? [{ id: 1, type: 'text', text }] : []
}

/** Email-safe HTML for the blocks. Product details always come from the catalogue, never from the client. */
export function buildBody(blocks: NlBlock[], products: Map<string, Product>): string {
  const site = siteUrl()
  const abs = (u: string) => (u.startsWith('/') ? site + u : u)
  const html = blocks.map(b => {
    switch (b.type) {
      case 'heading':
        return b.text.trim() ? `<h2 style="margin:0 0 16px;font-family:${FONT};font-size:26px;line-height:1.25;text-align:center;color:#191815">${esc(b.text)}</h2>` : ''
      case 'text':
        return b.text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
          .map(p => `<p style="margin:0 0 14px;font-family:${FONT};font-size:17px;line-height:1.6;color:#191815">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
      case 'image':
        return b.src
          ? `<p style="margin:0 0 16px;text-align:center"><img src="${esc(abs(b.src))}" alt="${esc(b.alt)}" width="520" style="max-width:100%;height:auto;border:0;border-radius:8px"></p>`
            + (b.caption ? `<p style="margin:-8px 0 16px;text-align:center;font-family:${FONT};font-size:14px;color:#777">${esc(b.caption)}</p>` : '')
          : ''
      case 'product': {
        const p = products.get(b.slug)
        if (!p) return ''
        const img = p.photos[0]
        const link = `${site}/shop/${encodeURIComponent(p.slug)}`
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border:1px solid #eee;border-radius:12px"><tr><td style="padding:16px;text-align:center;font-family:${FONT}">`
          + (img ? `<a href="${esc(link)}"><img src="${esc(abs(img.url))}" alt="${esc(img.alt)}" width="260" style="max-width:100%;height:auto;border:0"></a>` : '')
          + `<p style="margin:12px 0 4px;font-size:20px;color:#191815">${esc(p.name)}</p><p style="margin:0 0 12px;font-size:16px;color:#191815">${esc(money(p.price))}</p>`
          + `<a href="${esc(link)}" style="display:inline-block;padding:10px 26px;border-radius:999px;background:#191815;color:#ffffff;text-decoration:none;font-size:14px;letter-spacing:.04em;text-transform:uppercase">Shop now</a></td></tr></table>`
      }
      case 'button':
        return `<p style="margin:0 0 18px;text-align:center"><a href="${esc(abs(b.url))}" style="display:inline-block;padding:12px 28px;border-radius:999px;background:#191815;color:#ffffff;text-decoration:none;font-family:${FONT};font-size:14px;letter-spacing:.04em;text-transform:uppercase">${esc(b.label)}</a></p>`
      case 'divider':
        return '<hr style="border:0;border-top:1px solid #e6e2d8;margin:20px 0">'
    }
  }).filter(Boolean).join('\n')
  return `${encodeBlocks(blocks)}\n${html}`
}

/** Minimal brand wrapper, used only for the admin's own test email. Real sends are wrapped by the email templates. */
export function wrapTest(subject: string, body: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f2ec;padding:24px 0"><div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">`
    + `<div style="padding:22px;text-align:center;border-bottom:1px solid #eee;font-family:${FONT};font-size:26px;letter-spacing:.06em">BELLUXE<div style="font-size:10px;letter-spacing:.4em">STUDIOS</div></div>`
    + `<div style="padding:28px 28px 12px"><p style="margin:0 0 18px;font-family:${FONT};font-size:12px;color:#b7791f">TEST SEND: ${esc(subject)}</p>${body}</div>`
    + `<div style="padding:18px;text-align:center;background:#faf9f6;border-top:1px solid #eee;font-family:${FONT};font-size:12px;color:#888">You are receiving this test because you are signed in to the Belluxe admin.</div>`
    + `</div></body></html>`
}
