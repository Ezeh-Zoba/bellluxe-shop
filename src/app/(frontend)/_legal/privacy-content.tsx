import type { StoreSettings } from '@/lib/types'
import { A, P, Table, Ul, type LegalSection } from './legal-page'
import { ngn } from './business'

export function privacySections(settings: StoreSettings): LegalSection[] {
  const percent = settings.newsletterDiscountPercent
  const reward = settings.referralReward
  const email = settings.supportEmail
  return [
    {
      id: 'who-we-are',
      title: 'Who we are',
      body: <>
        <P>Belluxe Studios (&ldquo;Belluxe&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) is an online clothing store based in Lagos, Nigeria. We are the &ldquo;data controller&rdquo; for the personal information described in this policy, which means we decide why and how it is used. Our full business details are at the end of this page.</P>
        <P>We handle personal data in line with the Nigeria Data Protection Act 2023 (&ldquo;NDPA&rdquo;), the Nigeria Data Protection Regulation 2019 (&ldquo;NDPR&rdquo;) and the guidance of the Nigeria Data Protection Commission (&ldquo;NDPC&rdquo;).</P>
      </>,
    },
    {
      id: 'what-we-collect',
      title: 'What we collect',
      body: <>
        <Ul>
          <li><b className="text-ink">Account details:</b> name, email address and a password (stored only in scrambled form by our sign-in provider). If you sign in with Google, we receive your name and email from Google.</li>
          <li><b className="text-ink">Order details:</b> the items you buy, order totals, order history and status, and any discount or referral code used.</li>
          <li><b className="text-ink">Delivery details:</b> delivery name, address and phone number so a courier can reach you.</li>
          <li><b className="text-ink">Payment reference:</b> we keep only the payment reference and status returned by Paystack. Your card or bank details are entered on Paystack&rsquo;s payment page and are never seen or stored by us.</li>
          <li><b className="text-ink">Newsletter:</b> your email address and the date and place you subscribed.</li>
          <li><b className="text-ink">Support messages:</b> what you send us through the contact form or by email, and our replies.</li>
          <li><b className="text-ink">Technical data:</b> device and browser type, pages visited and basic log data. Cookies and similar storage are explained in our <A href="/cookies">Cookie policy</A>.</li>
        </Ul>
        <P>We do not knowingly collect sensitive personal data (such as health, religion or biometric data). Please do not send it to us.</P>
      </>,
    },
    {
      id: 'why-we-use-it',
      title: 'Why we use it and our lawful bases',
      body: <>
        <P>The NDPA requires a lawful basis for every use of personal data. These are ours:</P>
        <Table
          caption="Purposes and lawful bases"
          head={['Purpose', 'Lawful basis']}
          rows={[
            ['Create and run your account', 'Contract (you asked us to set up an account)'],
            ['Take, pay for, pack, ship and track your orders; send order emails', 'Contract (performing the sale to you)'],
            ['Keep records for tax, accounting and legal claims', 'Legal obligation'],
            ['Prevent fraud, abuse and misuse of discount or referral codes; keep the site secure', 'Legitimate interests (protecting the store and customers)'],
            ['Answer support messages', 'Contract or legitimate interests, depending on the question'],
            ['Send marketing emails and the newsletter', 'Consent (you can withdraw it at any time)'],
            ['Optional analytics and marketing cookies', 'Consent (only if you accept them)'],
            ['Improve the store and understand what is popular', 'Legitimate interests, or consent where cookies are involved'],
          ]}
        />
        <P>Where we rely on legitimate interests we balance them against your rights and freedoms. Where we rely on consent, you can withdraw it at any time without affecting what we did before.</P>
      </>,
    },
    {
      id: 'sharing',
      title: 'Who we share it with',
      body: <>
        <P>We do not sell your personal data. We share it only with service providers (&ldquo;processors&rdquo;) who help us run the store, under agreements that limit them to our instructions:</P>
        <Table
          caption="Service providers"
          head={['Provider', 'What they do']}
          rows={[
            ['Paystack', 'Processes card, bank and transfer payments and returns a payment reference to us.'],
            ['Mailtrap', 'Sends our transactional and newsletter emails.'],
            ['Firebase / Google', 'Sign-in and authentication (including Google sign-in) and related hosting services.'],
            ['Vercel', 'Hosts the website and its servers.'],
            ['Couriers and delivery partners', 'Receive your name, address and phone number to deliver your order.'],
          ]}
        />
        <P>We may also disclose data to professional advisers, to regulators, courts or law enforcement when the law requires it, or to a buyer if the business is ever sold (who would have to honour this policy).</P>
      </>,
    },
    {
      id: 'transfers',
      title: 'International transfers',
      body: <>
        <P>Some of our providers (for example Google, Vercel and Mailtrap) store or process data outside Nigeria. When your data leaves Nigeria we rely on the safeguards the NDPA allows, such as providers in countries with adequate protection, or contractual terms and security commitments that give your data an equivalent level of protection. Ask us at <A href={`mailto:${email}`}>{email}</A> if you want more detail.</P>
      </>,
    },
    {
      id: 'retention',
      title: 'How long we keep it',
      body: <>
        <Ul>
          <li><b className="text-ink">Orders and payment references:</b> up to 6 years, to meet tax and accounting duties.</li>
          <li><b className="text-ink">Account details:</b> while your account is open. If you delete it we remove or anonymise your details, except what we must keep for the records above.</li>
          <li><b className="text-ink">Newsletter email:</b> until you unsubscribe, after which we keep only a minimal record so we do not email you again.</li>
          <li><b className="text-ink">Support messages:</b> up to 3 years.</li>
          <li><b className="text-ink">Technical and cookie data:</b> as set out in the <A href="/cookies">Cookie policy</A>.</li>
        </Ul>
      </>,
    },
    {
      id: 'your-rights',
      title: 'Your rights',
      body: <>
        <P>Under the NDPA you can ask us to:</P>
        <Ul>
          <li>give you a copy of the personal data we hold about you (access) and, where possible, in a portable format;</li>
          <li>correct data that is wrong or incomplete;</li>
          <li>delete your data where we no longer need it;</li>
          <li>restrict how we use it while a concern is looked into;</li>
          <li>stop using it for direct marketing, or object to other uses based on our legitimate interests; and</li>
          <li>withdraw consent you gave us, at any time.</li>
        </Ul>
        <P>To use any of these rights, email <A href={`mailto:${email}`}>{email}</A>. We may need to confirm who you are first, and we will respond within the time the law allows (normally within one month).</P>
        <P>If you are not happy with how we handled your data you can complain to us, and you also have the right to complain to the Nigeria Data Protection Commission (NDPC) at <A href="https://ndpc.gov.ng">ndpc.gov.ng</A>.</P>
      </>,
    },
    {
      id: 'marketing',
      title: 'Marketing emails and unsubscribing',
      body: <>
        <P>We only send marketing emails (new drops, offers and the newsletter) to people who subscribed or opted in. Every marketing email has an unsubscribe link, and you can also email us to stop them. Unsubscribing does not stop order and service emails, such as order confirmations and delivery updates, which we must send to fulfil your order.</P>
      </>,
    },
    {
      id: 'newsletter-offer',
      title: `The ${percent}% first-order newsletter offer`,
      body: <>
        <P>When you subscribe to our newsletter we may give you a {percent}% discount code for your first order. The terms are:</P>
        <Ul>
          <li>one code per subscriber, valid for a single use on your first order only;</li>
          <li>the code is tied to the email address you subscribed with, and only works for an account or checkout using that email;</li>
          <li>it has no cash value, cannot be exchanged, sold or transferred, and cannot be combined with other discount codes unless we say so at the time;</li>
          <li>it applies to the item total and may not apply to shipping or to products we exclude; and</li>
          <li>we may refuse or cancel codes we reasonably believe were obtained or used abusively (for example by creating many addresses), and may change or withdraw the offer for future subscribers.</li>
        </Ul>
      </>,
    },
    {
      id: 'referrals',
      title: 'Referral rewards',
      body: <>
        <P>Our referral programme lets you share a personal code or link with a friend.</P>
        <Ul>
          <li>You earn credit (currently {reward > 0 ? ngn(reward) : 'an amount shown in your account'}) when the friend you referred makes their first order and that order is paid. The friend may receive credit too.</li>
          <li>Credit has no cash value, cannot be withdrawn or transferred, and can only be used towards purchases in our store.</li>
          <li>Referring yourself, using fake or duplicate accounts, or any other abuse voids the reward and may lead to account action.</li>
          <li>We may change, pause or end the programme or the reward amount at any time. Credit already earned will still be honoured unless it was obtained through abuse.</li>
        </Ul>
        <P>To run the programme we store who referred whom and the status of the referred order.</P>
      </>,
    },
    {
      id: 'children',
      title: 'Children',
      body: <>
        <P>Our store is not directed at anyone under 18 and we do not knowingly collect data from children. If you believe a child has given us personal data, contact us and we will delete it.</P>
      </>,
    },
    {
      id: 'security',
      title: 'Security',
      body: <>
        <P>We use reasonable technical and organisational measures to protect your data, including encrypted connections (HTTPS), access controls, hashed passwords handled by our sign-in provider and keeping card data entirely with Paystack. No online service is perfectly secure. If a breach is likely to put your rights at risk, we will tell the NDPC and affected people as the law requires.</P>
      </>,
    },
    {
      id: 'changes',
      title: 'Changes to this policy',
      body: <>
        <P>We may update this policy from time to time. The &ldquo;Last updated&rdquo; date at the top shows the latest version. If we make a significant change we will tell you, for example by email or a notice on the site.</P>
      </>,
    },
  ]
}
