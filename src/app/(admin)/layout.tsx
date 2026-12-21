import type { Metadata } from 'next'
import '../(frontend)/styles.css'

export const metadata: Metadata = { title: 'Admin | Belluxe Studios', robots: { index: false, follow: false } }

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>
}
