/* eslint-disable @next/next/no-img-element -- the API serves sized renditions; thumbnails are small */
'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { flattenCategories } from '@/features/admin/category-logic'
import { useEntitlements, usePermissions, useUrlFilters, useUsage } from '@/features/admin/hooks'
import { priceRange } from '@/features/admin/product-logic'
import {
  PRODUCT_FILTER_KEYS,
  useCategoryTree,
  useProducts,
  type ProductFilters,
} from '@/features/admin/queries'
import type { ProductRow } from '@/features/admin/types'
import { formatBdt } from '@/lib/format'
import {
  Badge,
  CheckRow,
  EmptyState,
  ErrorPanel,
  Field,
  LoadMore,
  Loading,
  PageHeader,
  Select,
  TextInput,
} from '../ui'

function thumb(p: ProductRow): { url: string; alt: string } | null {
  const img = p.image
  if (!img) return null
  const small = Object.values(img.renditions ?? {}).sort((a, b) => a.width - b.width)[0]
  return { url: small?.url ?? img.url, alt: img.alt ?? '' }
}

const STATUS_TONE = { active: 'good', draft: 'quiet', archived: 'warn' } as const

export function ProductList() {
  const { can } = usePermissions()
  const { plan } = useEntitlements()
  const usage = useUsage()
  const [filters, setFilters] = useUrlFilters(PRODUCT_FILTER_KEYS)
  const categories = useCategoryTree()
  const flat = useMemo(() => flattenCategories(categories.data ?? []), [categories.data])
  const list = useProducts(filters as ProductFilters)

  // Typing in the search box updates the URL a moment after the last key.
  const [typed, setTyped] = useState(filters.q)
  useEffect(() => {
    if (typed === filters.q) return
    const t = setTimeout(() => setFilters({ q: typed.trim() }), 350)
    return () => clearTimeout(t)
  }, [typed, filters.q, setFilters])

  const rows = list.data?.pages.flatMap((p) => p.data) ?? []
  const filtered = PRODUCT_FILTER_KEYS.some((k) => filters[k])
  const productsUsage = usage.data?.data.find((r) => r.key === 'products.max')

  return (
    <div>
      <PageHeader
        title="Products"
        description={
          productsUsage?.tracked && productsUsage.used !== null
            ? `${productsUsage.used} of ${productsUsage.limit} products used on your plan.`
            : undefined
        }
      >
        {plan.has('bulk_import.enabled') || plan.has('data_export.enabled') ? (
          <Button asChild variant="outline">
            <Link href="/admin/products/csv">Import / export</Link>
          </Button>
        ) : null}
        {can('products:write') ? (
          <Button asChild>
            <Link href="/admin/products/new">New product</Link>
          </Button>
        ) : null}
      </PageHeader>

      <form
        role="search"
        aria-label="Filter products"
        onSubmit={(e) => e.preventDefault()}
        className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Field label="Search" hint="Title or SKU">
          {(c) => (
            <TextInput
              {...c}
              type="search"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Status">
          {(c) => (
            <Select
              {...c}
              value={filters.status}
              onChange={(e) => setFilters({ status: e.target.value })}
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </Select>
          )}
        </Field>
        <Field label="Category">
          {(c) => (
            <Select
              {...c}
              value={filters.categoryId}
              onChange={(e) => setFilters({ categoryId: e.target.value })}
            >
              <option value="">All</option>
              {flat.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="flex flex-wrap items-end gap-3">
          <CheckRow
            label="Low stock only"
            checked={filters.lowStock === 'true'}
            onChange={(e) => setFilters({ lowStock: e.target.checked ? 'true' : '' })}
          />
          {filtered ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setTyped('')
                setFilters({ q: '', status: '', categoryId: '', lowStock: '' })
              }}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      </form>

      {list.isError ? (
        <ErrorPanel error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading text="Loading products…" />
      ) : rows.length === 0 ? (
        <EmptyState title={filtered ? 'No products match.' : 'No products yet.'}>
          {filtered ? 'Try fewer filters.' : 'Add your first product to start selling.'}
        </EmptyState>
      ) : (
        <>
          <ul
            className="divide-y divide-border rounded-md border-2 border-border"
            aria-label="Products"
          >
            {rows.map((p) => {
              const t = thumb(p)
              const low = p.totalStock <= 0
              return (
                <li
                  key={p.id}
                  className="grid grid-cols-[4rem_1fr] items-center gap-x-3 gap-y-1 p-3 sm:grid-cols-[4rem_1fr_auto_auto]"
                  data-testid="product-row"
                >
                  <div className="row-span-2 size-16 overflow-hidden rounded-md bg-surface sm:row-span-1">
                    {t ? (
                      <img
                        src={t.url}
                        alt={t.alt}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="block min-h-11 truncate py-2 font-bold"
                    >
                      {p.title}
                    </Link>
                    <p className="truncate text-sm text-muted-foreground">/{p.slug}</p>
                  </div>
                  <div className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 sm:col-start-3">
                    <Badge tone={STATUS_TONE[p.status]}>{p.status}</Badge>
                    <span className="font-semibold">
                      {priceRange(p.minPrice, p.maxPrice, (n) => formatBdt(n, 'en'))}
                    </span>
                  </div>
                  <div className="col-start-2 sm:col-start-4 sm:text-right">
                    <Badge tone={low ? 'bad' : 'quiet'}>
                      {low ? 'Out of stock' : `${p.totalStock} in stock`}
                    </Badge>
                  </div>
                </li>
              )
            })}
          </ul>
          <LoadMore
            noun="products"
            shown={rows.length}
            hasMore={!!list.hasNextPage}
            loading={list.isFetchingNextPage}
            onMore={() => void list.fetchNextPage()}
          />
        </>
      )}
    </div>
  )
}
