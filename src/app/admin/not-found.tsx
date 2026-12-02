import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'

export default function AdminNotFound() {
  return (
    <div className="max-w-2xl">
      <p className="font-semibold text-primary">404</p>
      <h1 className="mt-2 text-3xl font-bold">Page not found</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        There is no such page in the store admin.
      </p>
      <Link href="/admin" className={`${buttonVariants()} mt-8 no-underline`}>
        Back to the admin home
      </Link>
    </div>
  )
}
