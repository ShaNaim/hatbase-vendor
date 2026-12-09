'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useProduct } from '@/features/admin/queries'
import { Badge, ConfirmDialog, ErrorPanel, Loading, PageHeader } from '../ui'
import { ImagesPanel } from './images-panel'
import { ProductForm } from './product-form'
import { VariantsPanel } from './variants-panel'

export function ProductEditor({ id }: { id: string }) {
  const router = useRouter()
  const { can } = usePermissions()
  const query = useProduct(id)
  const [confirm, setConfirm] = useState(false)
  const remove = useStaffMutation({
    mutationFn: () => staff.delete(`products/${id}`),
    success: 'Product deleted.',
    invalidate: [['products'], ['dashboard']],
    onSuccess: () => router.push('/admin/products'),
    onError: () => setConfirm(false),
  })

  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading text="Loading product…" />
  const product = query.data
  return (
    <div className="space-y-6">
      <p>
        <Link href="/admin/products">← All products</Link>
      </p>
      <PageHeader title={product.title}>
        <Badge
          tone={
            product.status === 'active' ? 'good' : product.status === 'archived' ? 'warn' : 'quiet'
          }
        >
          {product.status}
        </Badge>
        {product.status === 'active' ? (
          <Button asChild variant="outline">
            <Link href={`/en/product/${product.slug}`} target="_blank" rel="noreferrer">
              View in shop<span className="sr-only"> (opens in a new tab)</span>
            </Link>
          </Button>
        ) : null}
      </PageHeader>
      <ProductForm product={product} />
      <VariantsPanel product={product} />
      <ImagesPanel product={product} />
      {can('products:write') ? (
        <section aria-labelledby="danger-h" className="rounded-md border-2 border-destructive p-4">
          <h2 id="danger-h" className="text-xl font-bold">
            Delete product
          </h2>
          <p className="mt-1 text-muted-foreground">
            The product leaves the shop, its web address and SKUs become free again, and its
            pictures are detached. This cannot be undone.
          </p>
          <Button
            type="button"
            className="mt-3 bg-destructive hover:bg-destructive/90"
            onClick={() => setConfirm(true)}
          >
            Delete this product
          </Button>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={`Delete ${product.title}?`}
            description="This removes it from the shop for good."
            confirmLabel="Delete product"
            busy={remove.isPending}
            onConfirm={() => remove.mutate(undefined)}
          />
        </section>
      ) : null}
    </div>
  )
}
