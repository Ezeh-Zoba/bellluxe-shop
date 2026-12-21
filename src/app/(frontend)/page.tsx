import { getStore } from '@/lib/store-data'
import Storefront from './storefront'

export default async function HomePage() {
  return <Storefront {...await getStore()} route="home" />
}
