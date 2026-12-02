import type { Metadata } from 'next'
import { BrandMark } from '@/components/storefront/brand-mark'
import '../globals.css'

// The staff panel is English only and must never be indexed.
export const metadata: Metadata = {
  title: { default: 'Store admin', template: '%s | Store admin' },
  robots: { index: false, follow: false, nocache: true },
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col md:flex-row">
        <a
          href="#admin-main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-md focus:bg-accent focus:px-4 focus:font-semibold focus:text-accent-foreground"
        >
          Skip to main content
        </a>
        <aside
          aria-label="Admin sidebar"
          className="border-b border-border bg-surface md:w-64 md:shrink-0 md:border-b-0 md:border-r"
        >
          <div className="flex items-center gap-2.5 px-4 py-3">
            <BrandMark className="size-9" />
            <div className="leading-tight">
              <div className="text-lg font-bold">Mati &amp; Moni</div>
              <div className="text-sm text-muted-foreground">Store admin</div>
            </div>
          </div>
          <div className="stitch" aria-hidden="true" />
          <p className="px-4 py-4 text-sm text-muted-foreground">
            Sections will be listed here once staff sign-in exists.
          </p>
        </aside>
        <main id="admin-main" className="flex-1 px-4 py-8 sm:px-8">
          {children}
        </main>
      </body>
    </html>
  )
}
