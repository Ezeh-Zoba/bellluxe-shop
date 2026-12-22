import { getStorefrontData } from '../_lib/data'
import { cookieSections } from '../_legal/cookies-content'
import LegalPage, { legalMetadata } from '../_legal/legal-page'
import Storefront from '../storefront'

export const metadata = legalMetadata(
  '/cookies',
  'Cookie policy',
  'Which cookies and similar storage Belluxe Studios uses, why, and how to change your cookie choices.',
)

export default async function CookiesPage() {
  const data = await getStorefrontData()
  return <Storefront {...data} route="cookies">
    <LegalPage
      kick="Legal"
      title="Cookie policy"
      intro="What we store in your browser, why, and how you stay in control."
      sections={cookieSections(data.settings)}
      supportEmail={data.settings.supportEmail}
    />
  </Storefront>
}
