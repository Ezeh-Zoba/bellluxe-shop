// Branded transactional + marketing email templates: render(kind, data) -> { subject, html, text }.
//
// Pure and synchronous (no I/O) so it is trivial to preview and to test. Layout is table-based with
// inline styles (the only thing mail clients reliably support). EVERY interpolated value goes through
// escapeHtml; URLs additionally go through safeUrl. Palette matches the storefront: ink/paper with the
// sand-gold accent used on the "Knowledge Is Power" band.
//
// `data` shapes per kind (all tolerant: extra keys are ignored, common aliases accepted):
//   welcome             { name?, siteUrl? }
//   verify              { name?, verifyUrl | url | link }
//   password-reset      { name?, resetUrl | url | link }
//   newsletter-welcome  { code?, percent?, unsubscribeUrl? }
//   newsletter          { subject, preview?, bodyHtml, unsubscribeUrl? }
//   order-confirmed     { order }
//   order-shipped       { order }                      (uses order.trackingNumber / order.carrier)
//   order-delivered     { order }
//   order-cancelled     { order, refunded?, wasPaid? }
//   low-stock           { items: {slug,name,stock}[], orderId?, issues?: string[] }
//   back-in-stock       { name, slug, color?, size?, image? }   (links to `${site}/shop/<slug>`)
//   contact-message     { name, email, subject?, message, messageId? }   (sent to the store, not the customer)
//   admin-new-order     { order }                      (sent to the store when an order is paid)
// order-ready         { order, pickupAddress?, pickupHours? }   (store pickup only: "ready to collect")
// Pickup orders also take pickupAddress / pickupHours on order-confirmed, order-ready, order-delivered and admin-new-order.
// Optional on every kind: siteUrl, supportEmail.
import { CONTACT_EMAIL, INSTAGRAM_URL, TIKTOK_HANDLE, TIKTOK_URL } from '@/lib/brand-contact'
import type { Address, EmailKind, Order } from '@/lib/types'
import { escapeHtml as esc, formatDate, formatNaira, formatNairaHtml } from './format'
import { htmlToText, safeUrl, sanitizeEmailHtml } from './sanitize'

export type EmailData = Record<string, unknown>
export type RenderedEmail = { subject: string; html: string; text: string }

export const BRAND = { name: 'Belluxe Studios', tagline: 'Knowledge Is Power' } as const

const C = {
  ink: '#191815', brand: '#334678', night: '#22201b', paper: '#faf9f6', panel: '#eeece6', line: '#d7d3ca', muted: '#625e55',
  gold: '#b8975a', sand: '#e2d3b9', cream: '#faf6ed', canvas: '#efece4', white: '#ffffff', warn: '#8a2c1a', warnBg: '#fbeeea',
} as const
const SERIF = "Georgia, 'Times New Roman', Times, serif"
const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif"
const MONO = "'Courier New', Courier, monospace"

// ------------------------------------------------------------------ data helpers

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (d: EmailData, ...keys: string[]): string | undefined => {
  for (const k of keys) {
    const v = d[k]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return undefined
}
const firstName = (name?: string): string => (name ?? '').trim().split(/\s+/)[0] ?? ''
const oneLine = (s: string): string => s.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim()
/** "Hi Ada, your order..." when a first name is known, else the sentence as written. Plain text (escape for HTML). */
const greet = (first: string, sentence: string): string =>
  first ? `Hi ${first}, ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}` : sentence

function orderFrom(kind: EmailKind, d: EmailData): Order {
  const o = isObj(d.order) ? d.order : d
  if (typeof o.id !== 'string' || !Array.isArray(o.lines)) throw new Error(`render("${kind}") needs an order`)
  return o as unknown as Order
}

type Ctx = { site: string; support?: string; instagram?: string }
const link = (ctx: Ctx, path: string): string => `${ctx.site}${path}`

function imageUrl(src: string | undefined, ctx: Ctx): string | null {
  if (!src) return null
  const abs = src.startsWith('/') ? `${ctx.site}${src}` : src
  return /^https?:\/\//i.test(abs) ? abs : null
}

const isPickup = (o: Pick<Order, 'fulfilment'>): boolean => o.fulfilment === 'pickup'

/**
 * The gift flag and order note the customer typed in the bag. The customer's email echoes them back ("this is what we
 * received"); the store's new-order email shows them as packing instructions. Both come from the customer, so they are escaped.
 */
const extrasHtml = (o: Pick<Order, 'gift' | 'customerNote'>, staff = false): string => {
  const note = o.customerNote?.trim()
  if (!o.gift && !note) return ''
  const parts = [
    o.gift ? (staff ? '<strong>GIFT ORDER.</strong> Pack it accordingly.' : '<strong>Gift order.</strong> This order is marked as a gift.') : '',
    note ? `<strong>${staff ? 'Customer note' : 'Your note'}:</strong><br>${esc(note).replace(/\r?\n/g, '<br>')}` : '',
  ].filter(Boolean)
  return notice(parts.join('<br><br>'))
}
const extrasText = (o: Pick<Order, 'gift' | 'customerNote'>, staff = false): string[] => {
  const note = o.customerNote?.trim()
  if (!o.gift && !note) return []
  return [
    ...(o.gift ? [staff ? 'GIFT ORDER: pack it accordingly.' : 'Gift order: this order is marked as a gift.'] : []),
    ...(note ? [`${staff ? 'Customer note' : 'Your note'}: ${note.replace(/\r?\n/g, ' ')}`] : []),
    '',
  ]
}
const pickupLines = (d: EmailData): string[] => [str(d, 'pickupAddress'), str(d, 'pickupHours') && `Opening hours: ${str(d, 'pickupHours')}`].filter((v): v is string => !!v)

const addressLines = (name: string, a: Address): string[] =>
  [name, a?.line1, a?.line2, [a?.city, a?.state].filter(Boolean).join(', '), a?.country, a?.phone].filter((v): v is string => !!v && !!v.trim())

// ------------------------------------------------------------------ html building blocks

const eyebrow = (t: string) =>
  `<p style="margin:0 0 10px;font-family:${SANS};font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${C.gold};">${esc(t)}</p>`
const heading = (t: string) =>
  `<h1 style="margin:0 0 18px;font-family:${SERIF};font-size:30px;line-height:1.2;font-weight:normal;color:${C.ink};">${esc(t)}</h1>`
/** `html` must already be escaped / trusted markup. */
const para = (html: string, o: { size?: number; color?: string; mb?: number } = {}) =>
  `<p style="margin:0 0 ${o.mb ?? 16}px;font-family:${SANS};font-size:${o.size ?? 15}px;line-height:1.65;color:${o.color ?? C.ink};">${html}</p>`
const small = (html: string) => para(html, { size: 12, color: C.muted })
const label = (t: string) =>
  `<p style="margin:0 0 6px;font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.muted};">${esc(t)}</p>`
const rule = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="height:1px;line-height:1px;font-size:1px;background:${C.line};">&nbsp;</td></tr></table>`
const spacer = (h: number) => `<div style="height:${h}px;line-height:${h}px;font-size:${h}px;">&nbsp;</div>`

function button(text: string, url: string): string {
  const href = safeUrl(url) ?? '#'
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 26px;"><tr><td bgcolor="${C.brand}" style="background:${C.brand};"><a href="${esc(href)}" target="_blank" style="display:inline-block;padding:15px 34px;border:1px solid ${C.brand};font-family:${SANS};font-size:12px;font-weight:bold;letter-spacing:3px;text-transform:uppercase;color:${C.sand};text-decoration:none;">${esc(text)}</a></td></tr></table>`
}

function codeBox(code: string, caption: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px;"><tr><td align="center" bgcolor="${C.night}" style="padding:24px 12px;background:${C.night};border:1px solid ${C.gold};"><div style="font-family:${SANS};font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${C.sand};margin-bottom:10px;">${esc(caption)}</div><div style="font-family:${MONO};font-size:28px;font-weight:bold;letter-spacing:5px;color:${C.cream};">${esc(code)}</div></td></tr></table>`
}

function notice(html: string, tone: 'warn' | 'info' = 'info'): string {
  const bg = tone === 'warn' ? C.warnBg : C.panel
  const bar = tone === 'warn' ? C.warn : C.gold
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr><td style="padding:16px 18px;background:${bg};border-left:3px solid ${bar};font-family:${SANS};font-size:14px;line-height:1.6;color:${C.ink};">${html}</td></tr></table>`
}

function itemsHtml(order: Order, ctx: Ctx): string {
  const withImages = order.lines.some(l => imageUrl(l.image, ctx))
  const rows = order.lines
    .map(l => {
      const variant = [l.color, l.size].filter(Boolean).join(' / ')
      const img = imageUrl(l.image, ctx)
      const border = `border-bottom:1px solid ${C.line};`
      const thumb = withImages
        ? `<td width="64" valign="top" style="padding:14px 14px 14px 0;${border}">${img ? `<img src="${esc(img)}" width="64" alt="${esc(l.name)}" style="display:block;width:64px;height:auto;border:0;background:${C.panel};">` : ''}</td>`
        : ''
      return `<tr>${thumb}<td valign="top" style="padding:14px 0;${border}font-family:${SANS};font-size:14px;line-height:1.5;color:${C.ink};"><strong>${esc(l.name)}</strong>${variant ? `<br><span style="color:${C.muted};font-size:13px;">${esc(variant)}</span>` : ''}<br><span style="color:${C.muted};font-size:13px;">Qty ${esc(l.qty)} &times; ${formatNairaHtml(l.unitPrice)}</span></td><td valign="top" align="right" style="padding:14px 0 14px 12px;${border}font-family:${SANS};font-size:14px;color:${C.ink};white-space:nowrap;">${formatNairaHtml(l.unitPrice * l.qty)}</td></tr>`
    })
    .join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 4px;">${rows}</table>`
}

function totalsHtml(order: Order): string {
  const row = (name: string, value: string, strong = false) =>
    `<tr><td style="padding:${strong ? '12px' : '5px'} 0 ${strong ? '0' : '5px'};${strong ? `border-top:1px solid ${C.ink};` : ''}font-family:${SANS};font-size:${strong ? 16 : 14}px;${strong ? 'font-weight:bold;' : ''}color:${strong ? C.ink : C.muted};">${name}</td><td align="right" style="padding:${strong ? '12px' : '5px'} 0 ${strong ? '0' : '5px'};${strong ? `border-top:1px solid ${C.ink};` : ''}font-family:${SANS};font-size:${strong ? 16 : 14}px;${strong ? 'font-weight:bold;' : ''}color:${C.ink};white-space:nowrap;">${value}</td></tr>`
  const rows = [row('Subtotal', formatNairaHtml(order.subtotal))]
  if (order.discount > 0) rows.push(row(`Discount${order.discountCode ? ` (${esc(order.discountCode)})` : ''}`, `&minus;${formatNairaHtml(order.discount)}`))
  rows.push(row(isPickup(order) ? 'Store pickup' : 'Shipping', order.shipping > 0 ? formatNairaHtml(order.shipping) : 'Free'))
  if ((order.creditUsed ?? 0) > 0) rows.push(row('Referral credit', `&minus;${formatNairaHtml(order.creditUsed ?? 0)}`))
  rows.push(row('Total', formatNairaHtml(order.total), true))
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 24px;">${rows.join('')}</table>`
}

/** Delivery orders show the address; pickup orders show where to collect (or that we will confirm it). */
function addressHtml(order: Order, title = 'Shipping to', d: EmailData = {}): string {
  if (isPickup(order)) {
    const where = pickupLines(d)
    const phone = order.address?.phone
    const lines = [...(where.length ? where : ['We will confirm the pickup address in your ready-to-collect email.']), ...(phone ? [`Contact: ${phone}`] : [])]
    return `${label(title === 'Shipping to' || title === 'Delivering to' ? 'Collect from' : 'Pickup order')}${para(lines.map(esc).join('<br>'), { mb: 22 })}`
  }
  const lines = addressLines(order.name, order.address).map(esc).join('<br>')
  return `${label(title)}${para(lines, { mb: 22 })}`
}

function trackingHtml(order: Order): string {
  const parts: string[] = []
  if (order.carrier) parts.push(`<strong>Carrier:</strong> ${esc(order.carrier)}`)
  if (order.trackingNumber) parts.push(`<strong>Tracking number:</strong> <span style="font-family:${MONO};letter-spacing:1px;">${esc(order.trackingNumber)}</span>`)
  return notice(parts.length ? parts.join('<br>') : 'Tracking details will follow shortly. Reply to this email if you need an update.')
}

// ------------------------------------------------------------------ plain-text building blocks

const T = {
  money: (n: number) => formatNaira(n),
  items: (order: Order): string[] =>
    order.lines.map(l => {
      const variant = [l.color, l.size].filter(Boolean).join(' / ')
      return `- ${l.name}${variant ? ` (${variant})` : ''}  x${l.qty}  ${formatNaira(l.unitPrice * l.qty)}`
    }),
  totals: (order: Order): string[] => [
    `Subtotal: ${formatNaira(order.subtotal)}`,
    ...(order.discount > 0 ? [`Discount${order.discountCode ? ` (${order.discountCode})` : ''}: -${formatNaira(order.discount)}`] : []),
    `${isPickup(order) ? 'Store pickup' : 'Shipping'}: ${order.shipping > 0 ? formatNaira(order.shipping) : 'Free'}`,
    ...((order.creditUsed ?? 0) > 0 ? [`Referral credit: -${formatNaira(order.creditUsed ?? 0)}`] : []),
    `Total: ${formatNaira(order.total)}`,
  ],
  address: (order: Order, title = 'Shipping to', d: EmailData = {}): string[] => isPickup(order)
    ? [(title === 'Shipping to' || title === 'Delivering to' ? 'Collect from' : 'Pickup order').toUpperCase(), ...(pickupLines(d).length ? pickupLines(d) : ['We will confirm the pickup address in your ready-to-collect email.']), ...(order.address?.phone ? [`Contact: ${order.address.phone}`] : [])]
    : [title.toUpperCase(), ...addressLines(order.name, order.address)],
  tracking: (order: Order): string[] => [
    ...(order.carrier ? [`Carrier: ${order.carrier}`] : []),
    ...(order.trackingNumber ? [`Tracking number: ${order.trackingNumber}`] : []),
    ...(!order.carrier && !order.trackingNumber ? ['Tracking details will follow shortly.'] : []),
  ],
}

// ------------------------------------------------------------------ layout

type Built = {
  subject: string
  preheader: string
  title: string
  body: string // html
  text: string[] // plain text lines
  /** Marketing mails carry an unsubscribe link instead of the support line. */
  unsubscribeUrl?: string
}

function footerParts(b: Built, ctx: Ctx): { html: string; text: string[] } {
  if (b.unsubscribeUrl) {
    const url = safeUrl(b.unsubscribeUrl)
    return {
      html: `You are receiving this email because you subscribed to ${esc(BRAND.name)} updates. Contact us at <a href="mailto:${esc(ctx.support || CONTACT_EMAIL)}" style="color:${C.sand};text-decoration:underline;">${esc(ctx.support || CONTACT_EMAIL)}</a>.${url ? `<br><a href="${esc(url)}" style="color:${C.sand};text-decoration:underline;">Unsubscribe</a>` : ''}`,
      text: [`You are receiving this email because you subscribed to ${BRAND.name} updates. Contact us at ${ctx.support || CONTACT_EMAIL}.`, ...(url ? [`Unsubscribe: ${url}`] : [])],
    }
  }
  const support = ctx.support || CONTACT_EMAIL
  return {
    html: `Questions? Reply to this email or write to <a href="mailto:${esc(support)}" style="color:${C.sand};text-decoration:underline;">${esc(support)}</a>.`,
    text: [`Questions? Reply to this email or write to ${support}.`],
  }
}

// The logo is a PNG served from the live site (public/brand/logo-lockup.png). Email clients need an absolute https URL, so when the
// site URL is unset or local we fall back to the public domain. It is navy on transparent, hence the white header band.
const PUBLIC_SITE = 'https://www.bellsluxury.com'
const publicBase = (ctx: Ctx): string => (ctx.site && /^https:\/\//.test(ctx.site) ? ctx.site : PUBLIC_SITE)
const logoUrl = (ctx: Ctx): string => `${publicBase(ctx)}/brand/logo-lockup.png`
const logoHome = (ctx: Ctx): string => publicBase(ctx)

// Instagram and TikTok icons: small PNGs from the live site (public/brand/email-*.png), because most mail apps do not draw SVG.
// Each link has alt text and a visible label under the icons so the row still works with images switched off.
function socialLinks(ctx: Ctx): { name: string; href: string; icon: string }[] {
  const ig = safeUrl(ctx.instagram ?? '') || INSTAGRAM_URL
  return [
    { name: 'Instagram', href: ig, icon: `${publicBase(ctx)}/brand/email-instagram.png` },
    { name: 'TikTok', href: TIKTOK_URL, icon: `${publicBase(ctx)}/brand/email-tiktok.png` },
  ]
}
function socialRow(ctx: Ctx): string {
  const links = socialLinks(ctx)
  const icons = links.map(l => `<a href="${esc(l.href)}" style="display:inline-block;margin:0 6px;text-decoration:none;"><img src="${esc(l.icon)}" width="36" height="36" alt="${esc(l.name)}" style="display:block;width:36px;height:36px;border:0;font-family:${SANS};font-size:11px;color:${C.sand};"></a>`).join('')
  const labels = links.map(l => `<a href="${esc(l.href)}" style="color:${C.sand};text-decoration:underline;">${esc(l.name === 'TikTok' ? `TikTok ${TIKTOK_HANDLE}` : l.name)}</a>`).join(' &nbsp;·&nbsp; ')
  return `<div style="margin-top:18px;line-height:0;">${icons}</div>
<div style="margin-top:10px;font-family:${SANS};font-size:12px;line-height:1.7;color:#b0a99c;">Follow us: ${labels}</div>`
}

function layout(b: Built, ctx: Ctx): string {
  const footer = footerParts(b, ctx)
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${esc(b.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.canvas};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(b.preheader)}${'&nbsp;&zwnj;'.repeat(24)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.canvas};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${C.white};">
<tr><td bgcolor="${C.brand}" style="height:6px;line-height:6px;font-size:6px;background:${C.brand};">&nbsp;</td></tr>
<tr><td align="center" bgcolor="${C.white}" style="padding:30px 32px 26px;background:${C.white};">
<a href="${esc(logoHome(ctx))}" style="text-decoration:none;"><img src="${esc(logoUrl(ctx))}" width="112" alt="${esc(BRAND.name)}. ${esc(BRAND.tagline)}" style="display:block;margin:0 auto;width:112px;max-width:100%;height:auto;border:0;font-family:${SERIF};font-size:20px;line-height:1.2;letter-spacing:6px;text-transform:uppercase;color:${C.brand};"></a>
</td></tr>
<tr><td bgcolor="${C.gold}" style="height:3px;line-height:3px;font-size:3px;background:${C.gold};">&nbsp;</td></tr>
<tr><td style="padding:40px 36px 14px;background:${C.white};">
${b.body}
</td></tr>
<tr><td align="center" bgcolor="${C.ink}" style="padding:28px 32px;background:${C.ink};">
<div style="font-family:${SERIF};font-size:12px;letter-spacing:4px;text-transform:uppercase;color:${C.sand};">${esc(BRAND.tagline)}</div>
<div style="margin-top:12px;font-family:${SANS};font-size:12px;line-height:1.7;color:#b0a99c;">${footer.html}</div>
${socialRow(ctx)}
<div style="margin-top:12px;font-family:${SANS};font-size:11px;color:#8a8478;">&copy; ${new Date().getFullYear()} ${esc(BRAND.name)}</div>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

function textLayout(b: Built, ctx: Ctx): string {
  const rule = '------------------------------------------------'
  return [
    BRAND.name.toUpperCase(),
    BRAND.tagline,
    rule,
    '',
    ...b.text,
    '',
    rule,
    ...footerParts(b, ctx).text,
    ...socialLinks(ctx).map(l => `${l.name}: ${l.href}`),
    `${BRAND.name} - ${BRAND.tagline}`,
  ].join('\n')
}

// ------------------------------------------------------------------ one builder per kind

type Builder = (d: EmailData, ctx: Ctx) => Built

const builders: Record<EmailKind, Builder> = {
  welcome(d, ctx) {
    const first = firstName(str(d, 'name'))
    const shop = link(ctx, '/shop')
    return {
      subject: `Welcome to ${BRAND.name}${first ? `, ${first}` : ''}`,
      preheader: 'Your account is ready. Step into the studio.',
      title: `Welcome to ${BRAND.name}`,
      body:
        eyebrow('Welcome') +
        heading(first ? `Welcome, ${first}.` : 'Welcome.') +
        para('Your Belluxe Studios account is ready. Track your orders, keep your delivery details for a faster checkout, and share your referral link to earn rewards when friends place their first order.') +
        button('Explore the collection', shop),
      text: [
        first ? `Welcome, ${first}.` : 'Welcome.',
        '',
        'Your Belluxe Studios account is ready. Track your orders, keep your delivery details for a faster checkout, and share your referral link to earn rewards when friends place their first order.',
        '',
        `Explore the collection: ${shop}`,
      ],
    }
  },

  verify(d, ctx) {
    const first = firstName(str(d, 'name'))
    const url = str(d, 'verifyUrl', 'url', 'link', 'actionUrl') ?? link(ctx, '/login')
    return {
      subject: 'Verify your email for Belluxe Studios',
      preheader: 'One quick step to confirm your email address.',
      title: 'Verify your email',
      body:
        eyebrow('Account') +
        heading('Confirm your email') +
        para(esc(greet(first, 'Please confirm your email address to finish setting up your Belluxe Studios account.'))) +
        button('Verify email', url) +
        small(`If the button does not work, copy this link into your browser:<br><span style="word-break:break-all;color:${C.ink};">${esc(url)}</span>`) +
        small('If you did not create an account, you can safely ignore this email.'),
      text: [
        greet(first, 'Please confirm your email address to finish setting up your Belluxe Studios account.'),
        '',
        `Verify your email: ${url}`,
        '',
        'If you did not create an account, you can safely ignore this email.',
      ],
    }
  },

  'password-reset'(d, ctx) {
    const first = firstName(str(d, 'name'))
    const url = str(d, 'resetUrl', 'url', 'link', 'actionUrl') ?? link(ctx, '/forgot-password')
    return {
      subject: 'Reset your Belluxe Studios password',
      preheader: 'Use this link to choose a new password.',
      title: 'Reset your password',
      body:
        eyebrow('Account') +
        heading('Reset your password') +
        para(esc(greet(first, 'We received a request to reset the password for your account. Choose a new one with the button below. For your security this link expires after a short time.'))) +
        button('Choose a new password', url) +
        small(`If the button does not work, copy this link into your browser:<br><span style="word-break:break-all;color:${C.ink};">${esc(url)}</span>`) +
        small('If you did not request this, you can safely ignore this email. Your password will not change.'),
      text: [
        greet(first, 'We received a request to reset the password for your account. For your security this link expires after a short time.'),
        '',
        `Choose a new password: ${url}`,
        '',
        'If you did not request this, you can safely ignore this email. Your password will not change.',
      ],
    }
  },

  'newsletter-welcome'(d, ctx) {
    const code = str(d, 'code')
    const percentRaw = typeof d.percent === 'number' && d.percent > 0 ? d.percent : 5
    const percent = Number.isInteger(percentRaw) ? String(percentRaw) : percentRaw.toFixed(1)
    const shop = link(ctx, '/shop')
    return {
      subject: code ? `Welcome to ${BRAND.name}: your ${percent}% code inside` : `Welcome to ${BRAND.name}`,
      preheader: code ? `Here is ${percent}% off your first order.` : 'You are on the list. First access to new pieces.',
      title: `Welcome to ${BRAND.name}`,
      unsubscribeUrl: str(d, 'unsubscribeUrl'),
      body:
        eyebrow('The studio list') +
        heading('You are in.') +
        para('Thank you for subscribing. You will be first to hear about new drops, restocks and studio notes.') +
        (code
          ? para(`As a thank you, here is <strong>${esc(percent)}% off your first order</strong>.`) +
            codeBox(code, `${percent}% off your first order`) +
            small('Single use. Valid on your first order only, with the email address this message was sent to. Enter it at checkout.')
          : '') +
        button('Shop the collection', shop),
      text: [
        'You are in.',
        '',
        'Thank you for subscribing. You will be first to hear about new drops, restocks and studio notes.',
        ...(code
          ? ['', `As a thank you, here is ${percent}% off your first order.`, `Your code: ${code}`, 'Single use. Valid on your first order only, with the email address this message was sent to. Enter it at checkout.']
          : []),
        '',
        `Shop the collection: ${shop}`,
      ],
    }
  },

  newsletter(d) {
    const subject = oneLine(str(d, 'subject') ?? `News from ${BRAND.name}`)
    const bodyHtml = sanitizeEmailHtml(str(d, 'bodyHtml', 'body') ?? '')
    const preview = str(d, 'preview', 'preheader')
    const unsubscribeUrl = str(d, 'unsubscribeUrl')
    return {
      subject,
      preheader: preview ?? subject,
      title: subject,
      unsubscribeUrl,
      // No forced heading: the admin's body brings its own (the subject is already the inbox headline).
      body: `<div style="font-family:${SANS};font-size:15px;line-height:1.7;color:${C.ink};">${bodyHtml}</div>` + spacer(18),
      text: [subject, '', htmlToText(bodyHtml)],
    }
  },

  'order-confirmed'(d, ctx) {
    const order = orderFrom('order-confirmed', d)
    const first = firstName(order.name)
    const track = link(ctx, '/account/orders')
    return {
      subject: `Order ${order.id} confirmed`,
      preheader: `Thank you${first ? `, ${first}` : ''}. We have received your payment for order ${order.id}.`,
      title: `Order ${order.id} confirmed`,
      body:
        eyebrow(`Order ${order.id}`) +
        heading('Thank you for your order') +
        para(esc(greet(first, isPickup(order) ? 'Your payment was successful and your order is confirmed. We will email you again as soon as it is ready to collect.' : 'Your payment was successful and your order is confirmed. We will email you again as soon as it ships.'))) +
        (isPickup(order) ? notice('<strong>Please wait for our "ready to collect" email before you visit the store.</strong> We are preparing your order now, and it may not be at the store until then.') : '') +
        small(`Placed ${esc(formatDate(order.createdAt))}`) +
        itemsHtml(order, ctx) +
        totalsHtml(order) +
        rule +
        spacer(22) +
        extrasHtml(order) +
        addressHtml(order, 'Shipping to', d) +
        button('View your order', track),
      text: [
        `Thank you for your order${first ? `, ${first}` : ''}.`,
        '',
        isPickup(order) ? `Order ${order.id} is confirmed. Your payment was successful and we will email you again as soon as it is ready to collect. Please wait for that email before you visit the store.` : `Order ${order.id} is confirmed. Your payment was successful and we will email you again as soon as it ships.`,
        `Placed ${formatDate(order.createdAt)}`,
        '',
        'ITEMS',
        ...T.items(order),
        '',
        ...T.totals(order),
        '',
        ...extrasText(order),
        ...T.address(order, 'Shipping to', d),
        '',
        `View your order: ${track}`,
      ],
    }
  },

  'order-ready'(d, ctx) {
    const order = orderFrom('order-ready', d)
    const first = firstName(order.name)
    const track = link(ctx, '/account/orders')
    return {
      subject: `Your order ${order.id} is ready to collect`,
      preheader: 'Your Belluxe Studios order is ready for pickup at the store.',
      title: `Order ${order.id} ready to collect`,
      body:
        eyebrow(`Order ${order.id}`) +
        heading('Your order is ready to collect') +
        para(esc(greet(first, 'Good news: your order is packed and waiting for you at the store.'))) +
        addressHtml(order, 'Collect from', d) +
        notice('Please bring your order number (<strong>' + esc(order.id) + '</strong>) and the name on the order.') +
        itemsHtml(order, ctx) +
        button('View your order', track),
      text: [
        greet(first, `Good news: your order ${order.id} is packed and waiting for you at the store.`),
        '',
        ...T.address(order, 'Collect from', d),
        '',
        `Please bring your order number (${order.id}) and the name on the order.`,
        '',
        'ITEMS',
        ...T.items(order),
        '',
        `View your order: ${track}`,
      ],
    }
  },

  'order-shipped'(d, ctx) {
    const order = orderFrom('order-shipped', d)
    const first = firstName(order.name)
    const track = link(ctx, '/account/orders')
    return {
      subject: `Your order ${order.id} is on its way`,
      preheader: order.trackingNumber ? `Tracking number ${order.trackingNumber}` : 'Your Belluxe Studios order has shipped.',
      title: `Order ${order.id} has shipped`,
      body:
        eyebrow(`Order ${order.id}`) +
        heading('Your order is on its way') +
        para(esc(greet(first, 'Good news: your order has shipped.'))) +
        trackingHtml(order) +
        itemsHtml(order, ctx) +
        spacer(18) +
        addressHtml(order, 'Delivering to') +
        button('View your order', track),
      text: [
        greet(first, `Good news: your order ${order.id} has shipped.`),
        '',
        ...T.tracking(order),
        '',
        'ITEMS',
        ...T.items(order),
        '',
        ...T.address(order, 'Delivering to'),
        '',
        `View your order: ${track}`,
      ],
    }
  },

  'order-delivered'(d, ctx) {
    const order = orderFrom('order-delivered', d)
    const first = firstName(order.name)
    const reviews = link(ctx, '/reviews')
    return {
      subject: isPickup(order) ? `Your order ${order.id} has been collected` : `Your order ${order.id} has been delivered`,
      preheader: isPickup(order) ? 'Thank you for collecting your Belluxe Studios order.' : 'Your Belluxe Studios order has arrived.',
      title: isPickup(order) ? `Order ${order.id} collected` : `Order ${order.id} delivered`,
      body:
        eyebrow(`Order ${order.id}`) +
        heading(isPickup(order) ? 'Thank you for collecting your order' : 'Your order has arrived') +
        para(esc(greet(first, isPickup(order) ? 'Your order has been collected. We hope you love it.' : 'Your order has been delivered. We hope you love it.'))) +
        itemsHtml(order, ctx) +
        spacer(18) +
        para('Wearing it? We would love to hear what you think. Your review helps others in the community.') +
        button('Share your thoughts', reviews) +
        small('Something not right? Reply to this email and we will make it right.'),
      text: [
        greet(first, isPickup(order) ? `Your order ${order.id} has been collected. We hope you love it.` : `Your order ${order.id} has been delivered. We hope you love it.`),
        '',
        'ITEMS',
        ...T.items(order),
        '',
        `Share your thoughts: ${reviews}`,
        '',
        'Something not right? Reply to this email and we will make it right.',
      ],
    }
  },

  'order-cancelled'(d, ctx) {
    const order = orderFrom('order-cancelled', d)
    const first = firstName(order.name)
    const refunded = d.refunded === true || order.status === 'refunded'
    const wasPaid = d.wasPaid === undefined ? (order.history ?? []).some(h => h.status === 'paid') : d.wasPaid === true
    const intro = refunded
      ? 'Your order has been refunded. The amount will be returned to your original payment method; depending on your bank this can take a few business days.'
      : wasPaid
        ? 'Your order has been cancelled. If a payment was taken, it will be refunded to your original payment method. Depending on your bank this can take a few business days.'
        : 'Your order has been cancelled and you have not been charged.'
    const shop = link(ctx, '/shop')
    return {
      subject: refunded ? `Your order ${order.id} has been refunded` : `Your order ${order.id} has been cancelled`,
      preheader: refunded ? 'Your refund is on its way.' : 'Your order has been cancelled.',
      title: refunded ? `Order ${order.id} refunded` : `Order ${order.id} cancelled`,
      body:
        eyebrow(`Order ${order.id}`) +
        heading(refunded ? 'Your order has been refunded' : 'Your order has been cancelled') +
        para(esc(greet(first, intro))) +
        itemsHtml(order, ctx) +
        totalsHtml(order) +
        para('If you did not expect this, or have any questions, just reply to this email.') +
        button('Continue shopping', shop),
      text: [
        greet(first, intro),
        '',
        `Order ${order.id}`,
        ...T.items(order),
        '',
        ...T.totals(order),
        '',
        'If you did not expect this, or have any questions, just reply to this email.',
        '',
        `Continue shopping: ${shop}`,
      ],
    }
  },

  'low-stock'(d, ctx) {
    const items = (Array.isArray(d.items) ? d.items : []).filter(isObj).map(i => ({
      name: String(i.name ?? i.slug ?? 'Product'),
      slug: String(i.slug ?? ''),
      stock: typeof i.stock === 'number' ? i.stock : null,
    }))
    const issues = (Array.isArray(d.issues) ? d.issues : []).filter((v): v is string => typeof v === 'string' && !!v.trim())
    const orderId = str(d, 'orderId')
    const inventory = link(ctx, '/admin/inventory')
    const orders = link(ctx, '/admin/orders')
    const subject = issues.length
      ? `Action needed: stock issue${orderId ? ` on order ${orderId}` : ''}`
      : items.length === 1
        ? `Low stock: ${items[0].name}${items[0].stock !== null ? ` (${items[0].stock} left)` : ''}`
        : `Low stock alert: ${items.length} items`
    const cell = `padding:10px 0;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:14px;color:${C.ink};`
    const rows = items
      .map(i => `<tr><td style="${cell}">${esc(i.name)}</td><td align="right" style="${cell}font-weight:bold;">${i.stock === null ? '-' : esc(i.stock)}</td></tr>`)
      .join('')
    return {
      subject,
      preheader: issues.length ? 'A paid order could not be fully reconciled with stock.' : 'Some products are running low.',
      title: subject,
      body:
        eyebrow('Inventory') +
        heading(issues.length ? 'Stock issue needs your attention' : 'Low stock alert') +
        (issues.length
          ? notice(
              `<strong>${orderId ? `Order ${esc(orderId)}` : 'An order'} was paid but stock could not be deducted automatically.</strong><br>${issues.map(esc).join('<br>')}<br><br>Review the order and adjust stock or contact the customer.`,
              'warn',
            )
          : '') +
        (items.length
          ? para(issues.length ? 'Current stock for the affected products:' : 'These products are at or below the low-stock threshold:') +
            `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;"><tr><td style="padding:0 0 8px;font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.muted};">Product</td><td align="right" style="padding:0 0 8px;font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.muted};">Left</td></tr>${rows}</table>`
          : '') +
        button(issues.length ? 'Open orders' : 'Open inventory', issues.length ? orders : inventory),
      text: [
        issues.length ? 'STOCK ISSUE NEEDS YOUR ATTENTION' : 'LOW STOCK ALERT',
        '',
        ...(issues.length ? [`${orderId ? `Order ${orderId}` : 'An order'} was paid but stock could not be deducted automatically.`, ...issues.map(i => `- ${i}`), ''] : []),
        ...(items.length ? [issues.length ? 'Current stock:' : 'At or below the low-stock threshold:', ...items.map(i => `- ${i.name}: ${i.stock === null ? 'untracked' : `${i.stock} left`}`), ''] : []),
        `${issues.length ? 'Open orders' : 'Open inventory'}: ${issues.length ? orders : inventory}`,
      ],
    }
  },

  'back-in-stock'(d, ctx) {
    const name = oneLine(str(d, 'name', 'productName') ?? 'Your item')
    const slug = str(d, 'slug') ?? ''
    const variant = [str(d, 'color'), str(d, 'size')].filter(Boolean).join(' / ')
    const url = link(ctx, slug ? `/shop/${encodeURIComponent(slug)}` : '/shop')
    const img = imageUrl(str(d, 'image'), ctx)
    return {
      subject: `Back in stock: ${name}`,
      preheader: `${name} is available again. Pieces this popular do not stay long.`,
      title: `${name} is back in stock`,
      body:
        eyebrow('Back in stock') +
        heading(`${name} is back`) +
        para(`Good news: the piece you were waiting for is available again${variant ? ` (you asked about <strong>${esc(variant)}</strong>)` : ''}. Stock is limited, so we would not wait.`) +
        (img ? `<div style="margin:0 0 22px;"><img src="${esc(img)}" width="280" alt="${esc(name)}" style="display:block;width:280px;max-width:100%;height:auto;border:0;background:${C.panel};"></div>` : '') +
        button('Shop it now', url) +
        small('You are receiving this one-time message because you asked to be told when this item returned. We will not email you about it again.'),
      text: [
        `${name} is back in stock.`,
        '',
        `Good news: the piece you were waiting for is available again${variant ? ` (you asked about ${variant})` : ''}. Stock is limited, so we would not wait.`,
        '',
        `Shop it now: ${url}`,
        '',
        'You are receiving this one-time message because you asked to be told when this item returned.',
      ],
    }
  },

  // Internal mail to the store inbox. The customer's address is in the body (the Mail adapter has no Reply-To).
  'contact-message'(d, ctx) {
    const name = oneLine(str(d, 'name') ?? 'Someone')
    const email = oneLine(str(d, 'email') ?? '')
    const subjectLine = oneLine(str(d, 'subject') ?? '')
    const message = typeof d.message === 'string' ? d.message : ''
    const messageId = str(d, 'messageId')
    const inbox = link(ctx, '/admin/messages')
    const safeMailto = email && !/[\s<>"]/.test(email) ? `mailto:${email}` : ''
    const msgHtml = esc(message).replace(/\r?\n/g, '<br>')
    return {
      subject: `New message from ${name}${subjectLine ? `: ${subjectLine}` : ''}`.slice(0, 200),
      preheader: oneLine(message).slice(0, 110) || 'New contact form message.',
      title: 'New contact message',
      body:
        eyebrow('Contact form') +
        heading('New message from the website') +
        notice(
          `<strong>From:</strong> ${esc(name)}<br><strong>Reply to:</strong> ${safeMailto ? `<a href="${esc(safeMailto)}" style="color:${C.ink};">${esc(email)}</a>` : esc(email)}${subjectLine ? `<br><strong>Subject:</strong> ${esc(subjectLine)}` : ''}`,
        ) +
        `<div style="margin:0 0 22px;padding:18px 20px;border:1px solid ${C.line};font-family:${SANS};font-size:15px;line-height:1.7;color:${C.ink};">${msgHtml}</div>` +
        small('To answer, use the "Reply to" address above: replying to this email goes to the store inbox, not the customer.') +
        button('Open messages', inbox),
      text: [
        'NEW MESSAGE FROM THE WEBSITE',
        '',
        `From: ${name}`,
        `Reply to: ${email}`,
        ...(subjectLine ? [`Subject: ${subjectLine}`] : []),
        ...(messageId ? [`Reference: ${messageId}`] : []),
        '',
        message,
        '',
        `Open messages: ${inbox}`,
      ],
    }
  },

  'admin-new-order'(d, ctx) {
    const order = orderFrom('admin-new-order', d)
    const orders = link(ctx, '/admin/orders')
    const phone = order.address.phone ? oneLine(order.address.phone) : ''
    const email = oneLine(order.email)
    const safeMailto = email && !/[\s<>"]/.test(email) ? `mailto:${email}` : ''
    const units = order.lines.reduce((n, l) => n + l.qty, 0)
    const subject = `New order ${order.id}: ${formatNaira(order.total)} (${units} ${units === 1 ? 'item' : 'items'})`
    return {
      subject,
      preheader: isPickup(order) ? `${oneLine(order.name)} paid ${formatNaira(order.total)}. Pack it for STORE PICKUP and mark it ready in the admin.` : `${oneLine(order.name)} paid ${formatNaira(order.total)}. Pack and ship it from the admin.`,
      title: subject,
      body:
        eyebrow(`Order ${order.id}`) +
        heading('New paid order') +
        notice(
          `<strong>Customer:</strong> ${esc(order.name)}<br><strong>Email:</strong> ${safeMailto ? `<a href="${esc(safeMailto)}" style="color:${C.ink};">${esc(email)}</a>` : esc(email)}${phone ? `<br><strong>Phone:</strong> ${esc(phone)}` : ''}${order.paymentReference ? `<br><strong>Payment reference:</strong> <span style="font-family:${MONO};">${esc(order.paymentReference)}</span>` : ''}`,
        ) +
        small(`Placed ${esc(formatDate(order.createdAt))}`) +
        itemsHtml(order, ctx) +
        totalsHtml(order) +
        rule +
        spacer(22) +
        (isPickup(order) ? notice('<strong>STORE PICKUP.</strong> No delivery. Mark the order Ready when it is packed: the customer is emailed to come and collect it.') : '') +
        extrasHtml(order, true) +
        addressHtml(order, 'Deliver to', d) +
        button('Open the order', orders),
      text: [
        `NEW PAID ORDER ${order.id}`,
        '',
        `Customer: ${order.name}`,
        `Email: ${email}`,
        ...(phone ? [`Phone: ${phone}`] : []),
        ...(order.paymentReference ? [`Payment reference: ${order.paymentReference}`] : []),
        `Placed ${formatDate(order.createdAt)}`,
        '',
        'ITEMS',
        ...T.items(order),
        '',
        ...T.totals(order),
        '',
        ...(isPickup(order) ? ['STORE PICKUP: no delivery. Mark the order Ready when it is packed.', ''] : []),
        ...extrasText(order, true),
        ...T.address(order, 'Deliver to', d),
        '',
        `Open the order: ${orders}`,
      ],
    }
  },
}

/** Render an email. Throws on an unknown kind or when an order kind is missing its order. */
export function render(kind: EmailKind, data: EmailData = {}): RenderedEmail {
  const build = builders[kind]
  if (!build) throw new Error(`Unknown email kind: ${String(kind)}`)
  const d = isObj(data) ? data : {}
  const ctx: Ctx = {
    site: (str(d, 'siteUrl') ?? process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, ''),
    support: str(d, 'supportEmail'),
    instagram: str(d, 'instagramUrl'),
  }
  const built = build(d, ctx)
  return { subject: oneLine(built.subject), html: layout(built, ctx), text: textLayout(built, ctx) }
}

export const EMAIL_KINDS = Object.keys(builders) as EmailKind[]
