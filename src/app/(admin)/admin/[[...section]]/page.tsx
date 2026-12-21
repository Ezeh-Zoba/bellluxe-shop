import { notFound } from 'next/navigation'
import { products } from '@/lib/seed-data'
import AdminApp from './admin-app'
import { sections } from './sections'

export function generateStaticParams() {
  return [{ section: [] }, ...sections.filter(s => s.slug).map(s => ({ section: [s.slug] }))]
}

export default async function AdminPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const [slug = '', extra] = (await params).section ?? []
  if (extra || !sections.some(s => s.slug === slug)) notFound()
  return <AdminApp section={slug} products={products} />
}
