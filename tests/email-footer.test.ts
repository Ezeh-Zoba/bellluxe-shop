// Email footer: contact email, Instagram and TikTok icons on marketing and transactional mails.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CONTACT_EMAIL, INSTAGRAM_URL, TIKTOK_URL } from '../src/lib/brand-contact'
import { render } from '../src/lib/emails/templates'

const marketing = { code: 'WELCOME10', percent: 10, unsubscribeUrl: 'https://example.com/u' }

describe('email footer', () => {
  it('has Instagram and TikTok icon links, with alt text, in the HTML', () => {
    const { html } = render('newsletter-welcome', marketing)
    assert.ok(html.includes(`href="${INSTAGRAM_URL}"`), 'default Instagram link')
    assert.ok(html.includes(`href="${TIKTOK_URL}"`), 'TikTok link')
    assert.match(html, /<img src="https:\/\/[^"]+\/brand\/email-instagram\.png"[^>]*alt="Instagram"/)
    assert.match(html, /<img src="https:\/\/[^"]+\/brand\/email-tiktok\.png"[^>]*alt="TikTok"/)
  })

  it('uses the Instagram link saved in settings when one is passed', () => {
    const { html, text } = render('newsletter-welcome', { ...marketing, instagramUrl: 'https://www.instagram.com/other_handle' })
    assert.ok(html.includes('href="https://www.instagram.com/other_handle"'))
    assert.ok(text.includes('Instagram: https://www.instagram.com/other_handle'))
  })

  it('ignores an unsafe Instagram link and falls back to the default', () => {
    const { html } = render('newsletter-welcome', { ...marketing, instagramUrl: 'javascript:alert(1)' })
    assert.ok(!html.includes('javascript:'))
    assert.ok(html.includes(`href="${INSTAGRAM_URL}"`))
  })

  it('always shows a contact email and lists both profiles in plain text', () => {
    const { html, text } = render('newsletter-welcome', marketing)
    assert.ok(html.includes(`mailto:${CONTACT_EMAIL}`))
    assert.ok(text.includes(CONTACT_EMAIL))
    assert.ok(text.includes(`TikTok: ${TIKTOK_URL}`))
    assert.ok(text.includes(`Instagram: ${INSTAGRAM_URL}`))
  })

  it('uses the support email from settings when given', () => {
    const { html } = render('newsletter-welcome', { ...marketing, supportEmail: 'help@example.com' })
    assert.ok(html.includes('mailto:help@example.com'))
  })
})
