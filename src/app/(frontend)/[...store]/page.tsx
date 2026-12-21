import { notFound } from 'next/navigation'
import { getStore, getProduct, getEdit } from '@/lib/store-data'
import Storefront from '../storefront'

const routes = ['shop', 'archive', 'collections', 'lookbook', 'about', 'contact', 'faq', 'shipping-returns', 'size-guide', 'account', 'wishlist', 'cart', 'checkout', 'order-confirmation']

export async function generateStaticParams() {
  const data = await getStore()
  return [
    ...routes.map(route => ({ store: [route] })),
    { store: ['account', 'orders'] },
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
  if (!routes.includes(route) || extra || (slug && !['shop', 'collections'].includes(route) && !(route === 'account' && slug === 'orders'))) notFound()
  const [data, item, edit] = await Promise.all([
    getStore(), slug && route === 'shop' ? getProduct(slug) : null,
    slug && route === 'collections' ? getEdit(slug) : null,
  ])
  if (slug && !item && !edit && route !== 'account') notFound()
  return <Storefront key={`${route}/${slug ?? ''}`} {...data} route={route === 'account' && slug === 'orders' ? 'account-orders' : route} item={item} edit={edit} />
}
