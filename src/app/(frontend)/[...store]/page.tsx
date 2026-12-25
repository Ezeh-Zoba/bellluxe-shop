import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getProduct, getEdit } from '@/lib/store-data'
import JsonLd from '@/components/json-ld'
import { STATIC_PAGES, breadcrumbJsonLd, collectionDescription, collectionJsonLd, pageMetadata, productDescription, productJsonLd, productTitle } from '@/lib/seo'
import { getStorefrontData, noIndex } from '../_lib/data'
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

// Real routes only: anything else (or an unknown slug) is a 404 in StorePage, so it gets a noindex placeholder here.
export async function generateMetadata({ params }: { params: Promise<{ store: string[] }> }): Promise<Metadata> {
  const [route, slug, extra] = (await params).store
  const missing: Metadata = { title: 'Page not found', robots: noIndex }
  if (!routes.includes(route) || extra || (slug && !['shop', 'collections'].includes(route))) return missing
  if (route === 'shop' && slug) {
    const product = await getProduct(slug)
    if (!product) return missing
    const collection = product.collection ? await getEdit(product.collection) : null
    return pageMetadata({ title: productTitle(product), description: productDescription(product, collection), path: `/shop/${product.slug}`, photos: product.photos.length ? product.photos : product.variants.flatMap(v => v.photos) })
  }
  if (route === 'collections' && slug) {
    const edit = await getEdit(slug)
    if (!edit) return missing
    return pageMetadata({ title: edit.title, description: collectionDescription(edit), path: `/collections/${edit.slug}`, photos: [edit.image] })
  }
  const page = STATIC_PAGES[route]
  return pageMetadata({ title: page.title, description: page.description, path: `/${route}`, noindex: page.noindex })
}

export default async function StorePage({ params }: { params: Promise<{ store: string[] }> }) {
  const [route, slug, extra] = (await params).store
  if (!routes.includes(route) || extra || (slug && !['shop', 'collections'].includes(route))) notFound()
  const [data, item, edit] = await Promise.all([
    getStorefrontData(), slug && route === 'shop' ? getProduct(slug) : null,
    slug && route === 'collections' ? getEdit(slug) : null,
  ])
  if (slug && !item && !edit) notFound()
  // Structured data from the same real records the page shows. Product: Product + BreadcrumbList. Collection:
  // CollectionPage + BreadcrumbList. Other routes: BreadcrumbList. Cart and wishlist are noindex, so no schema.
  const collection = item?.collection ? data.edits.find(e => e.slug === item.collection) : null
  const ld = item ? [productJsonLd(item, collection, data.settings?.ordersPaused === true), breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Shop', path: '/shop' }, { name: productTitle(item), path: `/shop/${item.slug}` }])]
    : edit ? [collectionJsonLd(edit, data.products), breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Collections', path: '/collections' }, { name: edit.title, path: `/collections/${edit.slug}` }])]
    : STATIC_PAGES[route]?.noindex ? [] : [breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: STATIC_PAGES[route].title, path: `/${route}` }])]
  return <>
    {ld.length > 0 && <JsonLd data={ld} />}
    <Storefront key={`${route}/${slug ?? ''}`} {...data} route={route} item={item} edit={edit} />
  </>
}
