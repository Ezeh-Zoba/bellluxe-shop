import type { StoreSettings } from '@/lib/types'
import { CookieSettingsButton } from '@/components/cookie-consent'
import { A, P, Table, Ul, type LegalSection } from './legal-page'

export function cookieSections(settings: StoreSettings): LegalSection[] {
  const email = settings.supportEmail
  return [
    {
      id: 'what-are-cookies',
      title: 'What are cookies?',
      body: <>
        <P>Cookies are small text files a website saves in your browser. We also use similar technology such as local storage and session storage, which works the same way for this purpose. Together we call them &ldquo;cookies&rdquo; in this policy.</P>
      </>,
    },
    {
      id: 'how-we-use-them',
      title: 'How we use them',
      body: <>
        <P>We group cookies into three types. Essential cookies are always on because the store cannot work without them. Analytics and marketing cookies are off until you choose to allow them.</P>
        <Table
          caption="Cookie categories"
          head={['Category', 'What it is for', 'Consent needed?']}
          rows={[
            ['Essential', 'Keeping your shopping bag, wishlist and sign-in session working, remembering light or dark mode, protecting against fraud and remembering your cookie choice.', 'No (always on)'],
            ['Analytics', 'Counting visits and seeing which pages and products people use, so we can improve the store.', 'Yes'],
            ['Marketing', 'Measuring our own adverts and showing relevant offers on other sites.', 'Yes'],
          ]}
        />
        <P>At the time of writing we use essential storage only. If we add analytics or marketing tools they will stay switched off until you accept them, and this page will be updated.</P>
      </>,
    },
    {
      id: 'cookies-we-set',
      title: 'Cookies and storage we set',
      body: <>
        <Table
          caption="Storage we set directly"
          mono
          head={['Name', 'Purpose', 'Lasts']}
          rows={[
            ['bl_consent', 'Remembers your cookie choice (first-party cookie, mirrored in local storage).', '12 months'],
            ['bl_session', 'Keeps you signed in to your account.', 'Session or until you sign out'],
            ['belluxe-bag, belluxe-saved, belluxe-saved-for-later, belluxe-recent (local storage)', 'Saves your shopping bag, wishlist and recently viewed items in this browser.', 'Until you clear them'],
            ['belluxe-theme (local storage)', 'Remembers light or dark mode.', 'Until you clear it'],
            ['bl_market', 'Remembers the country and currency you chose for prices.', '1 year'],
            ['bl_geo', 'Suggests a country for prices from the country your connection appears to be in. Only the country code is kept, never your IP address.', '1 day'],
            ['belluxe-newsletter, belluxe-popup-shown (local and session storage)', 'Remembers whether you have seen or dismissed the newsletter offer so we do not keep asking.', 'Up to 30 days, or the browser session'],
            ['belluxe-ref (local storage)', 'Remembers a referral link you opened, so a friend referral can be credited at sign-up.', 'Until used or cleared'],
          ]}
        />
        <P>Our service providers (such as Paystack when you pay, and Google when you use Google sign-in) may set their own cookies on their own pages. Their policies apply to those cookies.</P>
      </>,
    },
    {
      id: 'your-choices',
      title: 'Your choices',
      body: <>
        <P>When you first visit, a banner lets you accept all, allow essential only, or customise. You can change your mind at any time: <CookieSettingsButton className="text-ink underline underline-offset-4 hover:opacity-70">open cookie settings</CookieSettingsButton>.</P>
        <P>You can also block or delete cookies in your browser settings. If you block essential cookies, parts of the store such as the bag, checkout and sign-in may stop working. Your saved choice is kept for 12 months and then we ask again.</P>
      </>,
    },
    {
      id: 'more-information',
      title: 'More information',
      body: <>
        <P>Cookies can involve personal data. See our <A href="/privacy">Privacy policy</A> for how we use it and for your rights under the Nigeria Data Protection Act 2023. Questions about cookies? Email <A href={`mailto:${email}`}>{email}</A>.</P>
        <Ul>
          <li>We will update this policy when we change the cookies we use, and show the new date at the top.</li>
        </Ul>
      </>,
    },
  ]
}
