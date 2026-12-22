// GET/POST /api/newsletter/unsubscribe?email=<address>&token=<hmac>
// Target of the "Unsubscribe" link in every newsletter footer. GET shows a confirmation page (so mail
// scanners that pre-fetch links cannot unsubscribe anyone); POST performs the unsubscribe. Also accepts
// RFC 8058 one-click POSTs. The token is an HMAC of the address (see domain/unsubscribe.ts).
import { escapeHtml as esc } from '@/lib/emails/format'
import { unsubscribe } from '@/lib/domain/newsletter'
import { verifyUnsubscribeToken } from '@/lib/domain/unsubscribe'
import { normalizeEmail } from '@/lib/domain/util'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function page(title: string, body: string, status = 200): Response {
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} | Belluxe Studios</title></head>
<body style="margin:0;background:#faf9f6;color:#191815;font-family:Georgia,'Times New Roman',serif;">
<div style="max-width:520px;margin:0 auto;padding:72px 24px;text-align:center;">
<div style="letter-spacing:8px;text-transform:uppercase;font-size:20px;">Belluxe Studios</div>
<div style="margin-top:8px;letter-spacing:5px;text-transform:uppercase;font-size:10px;color:#b8975a;font-family:Arial,sans-serif;">Knowledge Is Power</div>
<h1 style="margin:48px 0 14px;font-weight:normal;font-size:28px;">${esc(title)}</h1>
<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.7;color:#625e55;">${body}</div>
</div></body></html>`
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
}

const button = 'display:inline-block;margin-top:24px;padding:14px 32px;background:#191815;color:#e2d3b9;border:0;font:bold 12px Arial,sans-serif;letter-spacing:3px;text-transform:uppercase;text-decoration:none;cursor:pointer;'
const invalid = () => page('This link is not valid', '<p>The unsubscribe link is invalid or incomplete. Reply to any of our emails and we will remove you by hand.</p>', 400)

async function credentials(request: Request): Promise<{ email: string; token: string }> {
  const url = new URL(request.url)
  let email = url.searchParams.get('email') ?? ''
  let token = url.searchParams.get('token') ?? ''
  if (request.method === 'POST') {
    try {
      const form = await request.formData()
      email = (form.get('email') as string | null) ?? email
      token = (form.get('token') as string | null) ?? token
    } catch {
      // one-click POSTs may carry no form body: the query string is enough
    }
  }
  return { email: normalizeEmail(email), token: token.trim() }
}

export async function GET(request: Request): Promise<Response> {
  const { email, token } = await credentials(request)
  if (!email || !verifyUnsubscribeToken(email, token)) return invalid()
  return page(
    'Unsubscribe',
    `<p>Stop sending newsletters to <strong style="color:#191815;">${esc(email)}</strong>?</p>
<form method="post" action="/api/newsletter/unsubscribe">
<input type="hidden" name="email" value="${esc(email)}"><input type="hidden" name="token" value="${esc(token)}">
<button type="submit" style="${button}">Confirm unsubscribe</button></form>`,
  )
}

export async function POST(request: Request): Promise<Response> {
  const { email, token } = await credentials(request)
  if (!email || !verifyUnsubscribeToken(email, token)) return invalid()
  const result = await unsubscribe(email)
  if (!result.ok) return invalid()
  return page('You have been unsubscribed', '<p>You will no longer receive newsletters from us. Order updates for purchases you make will still reach you.</p>')
}
