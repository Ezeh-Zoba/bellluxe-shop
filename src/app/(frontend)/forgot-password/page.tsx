import type { Metadata } from 'next'
import { modes } from '@/lib/services'
import { getStorefrontData, noIndex } from '../_lib/data'
import { ForgotForm } from '../auth-forms'
import { devToolsAllowed } from '../dev/guard'
import AuthFrame from '../auth-frame'
import Storefront from '../storefront'

export const metadata: Metadata = {
  title: 'Reset password | Belluxe Studios',
  description: 'Request a link to reset your Belluxe Studios password.',
  robots: noIndex,
}

export default async function ForgotPasswordPage() {
  const data = await getStorefrontData()
  return <Storefront {...data} route="forgot-password">
    <AuthFrame title="Reset password" intro="Forgot your password? It happens. We will email you a secure link to choose a new one.">
      <ForgotForm devMail={modes.mail === 'mock' && devToolsAllowed()} />
    </AuthFrame>
  </Storefront>
}
