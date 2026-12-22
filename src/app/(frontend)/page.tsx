import { getStorefrontData } from './_lib/data'
import Storefront from './storefront'

export default async function HomePage() {
  return <Storefront {...await getStorefrontData()} route="home" />
}
