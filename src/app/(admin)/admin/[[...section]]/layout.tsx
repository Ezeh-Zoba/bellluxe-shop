import { notFound } from 'next/navigation'
import { isKnownSection } from './sections'

// Validates the URL in a layout, which sits ABOVE loading.tsx's Suspense boundary. notFound() here runs before any
// streaming starts, so an unknown admin URL gets a real 404 status. (A notFound() inside the page would arrive after
// the loading shell has been sent, which fixes the status at 200.) Valid sections still show the loading shell.
export default async function SectionLayout({ children, params }: { children: React.ReactNode; params: Promise<{ section?: string[] }> }) {
  if (!isKnownSection((await params).section)) notFound()
  return children
}
