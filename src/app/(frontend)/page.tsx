import type { Metadata } from 'next'
import { HOME_DESCRIPTION, HOME_TITLE, pageMetadata } from '@/lib/seo'
import { getStorefrontData } from './_lib/data'
import Storefront from './storefront'

// Home keeps its own full title (no template suffix) and a description written for search results.
export const metadata: Metadata = pageMetadata({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: '/', absoluteTitle: true })

export default async function HomePage() {
  return <Storefront {...await getStorefrontData()} route="home" />
}
