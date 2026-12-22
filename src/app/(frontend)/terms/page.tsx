import { getStorefrontData } from '../_lib/data'
import LegalPage, { legalMetadata } from '../_legal/legal-page'
import { termsSections } from '../_legal/terms-content'
import Storefront from '../storefront'

export const metadata = legalMetadata(
  '/terms',
  'Terms of service',
  'The terms that apply when you use the Belluxe Studios website and buy from us: orders, payment, shipping, returns and more.',
)

export default async function TermsPage() {
  const data = await getStorefrontData()
  return <Storefront {...data} route="terms">
    <LegalPage
      kick="Legal"
      title="Terms of service"
      intro="The rules for using our store and buying from us. Please read them before you order."
      sections={termsSections(data.settings)}
      supportEmail={data.settings.supportEmail}
    />
  </Storefront>
}
