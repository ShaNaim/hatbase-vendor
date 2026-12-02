import type { Metadata } from 'next'
import '../globals.css'

// The staff panel is English only and must never be indexed.
export const metadata: Metadata = {
  title: { default: 'Store admin', template: '%s | Store admin' },
  robots: { index: false, follow: false, nocache: true },
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  )
}
