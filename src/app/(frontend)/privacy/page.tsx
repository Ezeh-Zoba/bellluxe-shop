import { getStorefrontData } from '../_lib/data'
import LegalPage, { legalMetadata } from '../_legal/legal-page'
import { privacySections } from '../_legal/privacy-content'
import Storefront from '../storefront'

export const metadata = legalMetadata(
  '/privacy',
  'Privacy policy',
  'How Belluxe Studios collects, uses and protects your personal data under the Nigeria Data Protection Act 2023, and the rights you have.',
)

export default async function PrivacyPage() {
  const data = await getStorefrontData()
  return <Storefront {...data} route="privacy">
    <LegalPage
      kick="Legal"
      title="Privacy policy"
      intro="What we collect, why we collect it, who we share it with and the choices you have, in plain language."
      sections={privacySections(data.settings)}
      supportEmail={data.settings.supportEmail}
    />
  </Storefront>
}
