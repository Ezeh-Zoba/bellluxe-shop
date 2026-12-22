import { notFound } from 'next/navigation'
import { getProduct, getEdit } from '@/lib/store-data'
import { getStorefrontData } from '../_lib/data'
import Storefront from '../storefront'

// The static catalog and content pages. Everything that depends on the visitor (login, signup, account,
// checkout, order confirmation) is its own dynamic route next to this folder, so this catch-all stays fully static.
const routes = ['shop', 'archive', 'collections', 'lookbook', 'about', 'contact', 'faq', 'shipping-returns', 'size-guide', 'wishlist', 'cart', 'reviews']

export async function generateStaticParams() {
  const data = await getStorefrontData()
  return [
    ...routes.map(route => ({ store: [route] })),
    ...data.products.map(p => ({ store: ['shop', p.slug] })),
    ...data.edits.map(e => ({ store: ['collections', e.slug] })),
  ]
}

export async function generateMetadata({ params }: { params: Promise<{ store: string[] }> }) {
  const [route, slug] = (await params).store
  const product = route === 'shop' && slug ? await getProduct(slug) : null
  const edit = route === 'collections' && slug ? await getEdit(slug) : null
  return { title: `${product?.name ?? edit?.title ?? route.replaceAll('-', ' ')} | Belluxe Studios`, description: product?.description ?? edit?.description ?? 'Explore Belluxe Studios. Knowledge Is Power — Est. 2020.' }
}

export default async function StorePage({ params }: { params: Promise<{ store: string[] }> }) {
  const [route, slug, extra] = (await params).store
  if (!routes.includes(route) || extra || (slug && !['shop', 'collections'].includes(route))) notFound()
  const [data, item, edit] = await Promise.all([
    getStorefrontData(), slug && route === 'shop' ? getProduct(slug) : null,
    slug && route === 'collections' ? getEdit(slug) : null,
  ])
  if (slug && !item && !edit) notFound()
  return <Storefront key={`${route}/${slug ?? ''}`} {...data} route={route} item={item} edit={edit} />
}
