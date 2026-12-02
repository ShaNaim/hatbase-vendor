import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import './globals.css'

// Shown for URLs that match no route at all (an unknown locale that bypasses the
// proxy, say). It sits outside every layout, so it brings its own <html> and styles.
export const metadata: Metadata = {
  title: 'Page not found | Mati & Moni',
  robots: { index: false },
}

export default function GlobalNotFound() {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col items-start justify-center px-4 py-16 sm:px-10">
        <main className="max-w-xl">
          <p className="font-semibold text-primary">404</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-5xl">We could not find that page</h1>
          <div className="stitch mt-4 w-24" aria-hidden="true" />
          <p className="mt-5 text-lg text-muted-foreground">
            পাতাটি খুঁজে পাওয়া যায়নি। The link may be old, or the page may not be open yet.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/en" className={`${buttonVariants()} no-underline`}>
              English
            </Link>
            <Link
              href="/bn"
              lang="bn"
              className={`${buttonVariants({ variant: 'outline' })} no-underline`}
            >
              বাংলা
            </Link>
          </div>
        </main>
      </body>
    </html>
  )
}
