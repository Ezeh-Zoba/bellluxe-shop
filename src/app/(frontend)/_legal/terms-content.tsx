import type { StoreSettings } from '@/lib/types'
import { ngn } from './business'
import { A, P, Table, Ul, type LegalSection } from './legal-page'

export function termsSections(settings: StoreSettings): LegalSection[] {
  const email = settings.supportEmail
  return [
    {
      id: 'about',
      title: 'About these terms',
      body: <>
        <P>These terms govern your use of the Belluxe Studios website and any purchase you make from us. By browsing the site, creating an account or placing an order you agree to them. If you do not agree, please do not use the site. How we handle your data is explained in our <A href="/privacy">Privacy policy</A> and <A href="/cookies">Cookie policy</A>.</P>
        <P>You must be at least 18 years old, or have a parent or guardian&rsquo;s permission, to place an order.</P>
      </>,
    },
    {
      id: 'orders',
      title: 'Orders and acceptance',
      body: <>
        <P>Showing a product on the site is an invitation to order, not a promise to sell. When you place an order we send an email confirming we received it. A contract is formed when we confirm that your payment succeeded and accept the order, usually by the order-confirmed email.</P>
        <P>We may decline or cancel an order, for example if an item is out of stock, a price or description contains an obvious error, we suspect fraud or misuse, or we cannot deliver to your address. If we cancel an order you have already paid for, we will refund it in full.</P>
      </>,
    },
    {
      id: 'prices-payment',
      title: 'Prices and payment',
      body: <>
        <Ul>
          <li>All prices are in Nigerian naira (NGN) and include any taxes we must charge unless stated otherwise.</li>
          <li>Shipping is added at checkout and shown before you pay.</li>
          <li>Payments are processed securely by Paystack. You pay on Paystack&rsquo;s page and we never see or store your full card details. Paystack&rsquo;s own terms apply to the payment.</li>
          <li>Discount codes and credit are applied at checkout and are subject to their own terms (see the <A href="/privacy#newsletter-offer">newsletter offer</A> and <A href="/privacy#referrals">referral rewards</A>).</li>
        </Ul>
      </>,
    },
    {
      id: 'shipping',
      title: 'Shipping',
      body: <>
        <P>We currently charge these shipping rates (the live rates are always shown at checkout):</P>
        <Table
          caption="Shipping zones and rates"
          head={['Destination', 'Rate']}
          rows={[
            ['Within Lagos', ngn(settings.shippingLagos)],
            ['Other states in Nigeria', ngn(settings.shippingNigeria)],
            ['International', 'Quoted by email before we ship'],
          ]}
        />
        <P>For international delivery, contact us at <A href={`mailto:${email}`}>{email}</A> with your address and items and we will send a quote. Customs duties and import taxes outside Nigeria are the buyer&rsquo;s responsibility. Rates, delivery times and any free-shipping offers may change, so please check <A href="/shipping-returns">Shipping &amp; returns</A> for the current details. The rate shown at checkout is the one that applies to your order.</P>
        <P>Delivery times are estimates, not guarantees. Please make sure your address and phone number are correct, because we cannot be responsible for delays caused by wrong details.</P>
      </>,
    },
    {
      id: 'returns',
      title: 'Returns and refunds',
      body: <>
        <P>Our returns and refunds policy, including time limits, condition of items and how refunds are paid, is set out on the <A href="/shipping-returns">Shipping &amp; returns</A> page and forms part of these terms. Nothing in these terms limits any rights you have under Nigerian consumer protection law.</P>
      </>,
    },
    {
      id: 'stock-errors',
      title: 'Stock, descriptions and errors',
      body: <>
        <P>We try to show accurate colours, sizes and descriptions, but screens differ and garments can vary slightly. Stock is limited and is only reserved once an order is paid. If we discover an error in a price or description after you order, we will contact you and you may confirm the order at the correct price or cancel it for a full refund.</P>
      </>,
    },
    {
      id: 'accounts',
      title: 'Your account',
      body: <>
        <P>Keep your sign-in details secret and tell us straight away if you think someone else has used your account. You are responsible for activity on your account. Provide accurate information and keep it up to date. We may suspend or close accounts that break these terms or are used for fraud or abuse, including misuse of discount and referral offers.</P>
      </>,
    },
    {
      id: 'prohibited',
      title: 'Prohibited use',
      body: <>
        <P>You agree not to:</P>
        <Ul>
          <li>use the site for anything unlawful or fraudulent, or place orders with a payment method you are not allowed to use;</li>
          <li>interfere with the site&rsquo;s security or operation, or try to access areas or data you are not meant to see;</li>
          <li>use bots, scrapers or automated tools to harvest content, prices or customer data, or to bulk-buy stock;</li>
          <li>abuse discount codes or referral rewards, for example with fake or duplicate accounts; or</li>
          <li>resell our products as if you were an authorised retailer, or misuse our name and brand.</li>
        </Ul>
      </>,
    },
    {
      id: 'intellectual-property',
      title: 'Intellectual property',
      body: <>
        <P>The Belluxe name, logo, designs, photographs, text and other content on this site belong to us or our licensors and are protected by copyright and trade mark law. You may view and share pages for personal, non-commercial use. You may not copy, modify, distribute or use our content commercially without our written permission.</P>
      </>,
    },
    {
      id: 'liability',
      title: 'Our liability',
      body: <>
        <P>Nothing in these terms excludes or limits liability that cannot lawfully be excluded, including for fraud or for death or personal injury caused by negligence. Subject to that, and to the extent the law allows, we are not liable for indirect or consequential losses, or for loss of profit, and our total liability to you for any order is limited to the amount you paid for that order. We are not responsible for delays or failures caused by events outside our reasonable control, such as courier disruption, power or network failures, or third-party service outages.</P>
        <P>The site is provided &ldquo;as is&rdquo;. We work to keep it available but cannot promise it will always be uninterrupted or error-free.</P>
      </>,
    },
    {
      id: 'changes',
      title: 'Changes to these terms',
      body: <>
        <P>We may update these terms from time to time. The version in force when you place an order applies to that order. Continued use of the site after a change means you accept the updated terms.</P>
      </>,
    },
    {
      id: 'governing-law',
      title: 'Governing law and disputes',
      body: <>
        <P>These terms are governed by the laws of the Federal Republic of Nigeria. Please contact us first at <A href={`mailto:${email}`}>{email}</A> so we can try to resolve any complaint informally. If we cannot, the courts of Lagos State have jurisdiction, without affecting any right you have to bring a claim elsewhere where the law gives you that right.</P>
      </>,
    },
  ]
}
