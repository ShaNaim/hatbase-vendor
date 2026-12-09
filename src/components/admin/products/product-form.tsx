'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { flattenCategories } from '@/features/admin/category-logic'
import {
  useAdminEnv,
  useEntitlements,
  usePermissions,
  useStaffMutation,
} from '@/features/admin/hooks'
import {
  emptyProductForm,
  formValuesOf,
  productFormSchema,
  toCreateBody,
  toPatchBody,
  type ProductFormValues,
} from '@/features/admin/product-form'
import { slugify } from '@/features/admin/product-logic'
import { useCategoryTree } from '@/features/admin/queries'
import type { ProductDetail } from '@/features/admin/types'
import { CheckRow, Field, Notice, Select, TextArea, TextInput } from '../ui'

type Props = {
  /** Present when editing; absent when creating. */
  product?: ProductDetail
}

const section = 'space-y-4 rounded-md border-2 border-border p-4'

/**
 * Title, description, status, categories, SEO and (while the product has no options) the one
 * variant's price and stock. Options, variants and pictures are their own sections on the
 * edit page, each saved on its own, so one big form never has to succeed or fail as a whole.
 */
export function ProductForm({ product }: Props) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const env = useAdminEnv()
  const { can } = usePermissions()
  const { plan } = useEntitlements()
  const categories = useCategoryTree()
  const simple = !product || product.options.length === 0
  const multiLanguage = plan.has('multi_language.enabled')
  const canWrite = can('products:write')

  const schema = useMemo(() => productFormSchema(simple), [simple])
  const initial = useMemo(() => (product ? formValuesOf(product) : emptyProductForm), [product])
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, setValue, control, reset } = form
  const { errors, dirtyFields } = formState
  // A saved product comes back from the API with its own values; show them as the new baseline.
  useEffect(() => reset(initial), [initial, reset])

  const title = useWatch({ control, name: 'title' })
  const chosen = useWatch({ control, name: 'categoryIds' })
  const flat = useMemo(() => flattenCategories(categories.data ?? []), [categories.data])

  const save = useStaffMutation({
    mutationFn: async (values: ProductFormValues) => {
      if (product)
        return (
          await staff.patch<{ data: ProductDetail }>(
            `products/${product.id}`,
            toPatchBody(values, product, multiLanguage),
          )
        ).data
      return (
        await staff.post<{ data: ProductDetail }>('products', toCreateBody(values, multiLanguage))
      ).data
    },
    success: (p) => (product ? 'Product saved.' : `Created ${p.title}.`),
    invalidate: [['products', 'list'], ['dashboard']],
    onSuccess: (saved) => {
      queryClient.setQueryData(['admin', env, 'products', 'detail', saved.id], saved)
      if (!product) router.push(`/admin/products/${saved.id}`)
    },
  })

  const onSubmit = handleSubmit((values) => save.mutate(values))
  const toggleCategory = (id: string, on: boolean) =>
    setValue('categoryIds', on ? [...chosen, id] : chosen.filter((c) => c !== id), {
      shouldDirty: true,
    })

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label={product ? 'Product details' : 'New product'}
      className="space-y-6"
    >
      {!canWrite ? <Notice>Your role can look at products but not change them.</Notice> : null}
      <fieldset disabled={!canWrite || save.isPending} className="min-w-0 space-y-6">
        <div className={section}>
          <h2 className="text-xl font-bold">Details</h2>
          <Field label="Title" required error={errors.title?.message}>
            {(c) => (
              <TextInput
                {...c}
                {...register('title', {
                  onChange: (e) => {
                    // Suggest a slug from the title until the person writes their own.
                    if (!product && !dirtyFields.slug) setValue('slug', slugify(e.target.value))
                  },
                })}
                autoComplete="off"
              />
            )}
          </Field>
          <Field
            label="Web address (slug)"
            hint={`Shown in the shop's link. Leave empty to make one from the title${title && !slugify(title) ? ' (Bengali titles need one typed here)' : ''}.`}
            error={errors.slug?.message}
          >
            {(c) => (
              <TextInput {...c} {...register('slug')} autoComplete="off" spellCheck={false} />
            )}
          </Field>
          <Field label="Status" error={errors.status?.message}>
            {(c) => (
              <Select {...c} {...register('status')}>
                <option value="draft">Draft: not in the shop</option>
                <option value="active">Active: for sale</option>
                <option value="archived">Archived: hidden</option>
              </Select>
            )}
          </Field>
          <Field
            label="Description"
            hint="Plain text or simple HTML (paragraphs, lists, bold). The platform cleans it."
            error={errors.descriptionHtml?.message}
          >
            {(c) => <TextArea {...c} rows={6} {...register('descriptionHtml')} />}
          </Field>
          <Field label="Tags" hint="Separate with commas." error={errors.tags?.message}>
            {(c) => <TextInput {...c} {...register('tags')} />}
          </Field>
        </div>

        {multiLanguage ? (
          <div className={section}>
            <h2 className="text-xl font-bold">Bengali (বাংলা)</h2>
            <Field label="Title in Bengali" error={errors.bnTitle?.message}>
              {(c) => <TextInput {...c} lang="bn" {...register('bnTitle')} />}
            </Field>
            <Field label="Description in Bengali" error={errors.bnDescription?.message}>
              {(c) => <TextArea {...c} lang="bn" rows={4} {...register('bnDescription')} />}
            </Field>
          </div>
        ) : null}

        {simple ? (
          <div className={section}>
            <h2 className="text-xl font-bold">Price and stock</h2>
            {!product ? (
              <p className="text-sm text-muted-foreground">
                For sizes or colours, save the product first and add options on the next page.
              </p>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Price (৳)" required error={errors.price?.message}>
                {(c) => <TextInput {...c} inputMode="decimal" {...register('price')} />}
              </Field>
              <Field
                label="Compare-at price (৳)"
                hint="The old price, shown crossed out."
                error={errors.compareAtPrice?.message}
              >
                {(c) => <TextInput {...c} inputMode="decimal" {...register('compareAtPrice')} />}
              </Field>
              <Field label="Cost (৳)" hint="Only staff see it." error={errors.costPrice?.message}>
                {(c) => <TextInput {...c} inputMode="decimal" {...register('costPrice')} />}
              </Field>
              <Field label="SKU" error={errors.sku?.message}>
                {(c) => <TextInput {...c} {...register('sku')} autoComplete="off" />}
              </Field>
              <Field label="Barcode" error={errors.barcode?.message}>
                {(c) => <TextInput {...c} {...register('barcode')} autoComplete="off" />}
              </Field>
              <Field label="Weight (grams)" error={errors.weightGrams?.message}>
                {(c) => <TextInput {...c} inputMode="numeric" {...register('weightGrams')} />}
              </Field>
              <Field
                label={product ? 'Stock' : 'Opening stock'}
                hint={
                  product
                    ? 'Setting a number here records an adjustment. Use Adjust stock to add or remove some.'
                    : undefined
                }
                error={errors.stock?.message}
              >
                {(c) => <TextInput {...c} inputMode="numeric" {...register('stock')} />}
              </Field>
              <Field label="Low-stock level" error={errors.lowStockThreshold?.message}>
                {(c) => <TextInput {...c} inputMode="numeric" {...register('lowStockThreshold')} />}
              </Field>
            </div>
            <CheckRow
              label="Count stock"
              hint="Off means it never runs out."
              {...register('trackInventory')}
            />
            <CheckRow
              label="Sell when out of stock"
              hint="Allow orders even at zero."
              {...register('allowBackorder')}
            />
          </div>
        ) : null}

        <div className={section}>
          <h2 className="text-xl font-bold">Categories</h2>
          {categories.isPending ? (
            <p className="text-muted-foreground">Loading categories…</p>
          ) : flat.length === 0 ? (
            <p className="text-muted-foreground">
              No categories yet. <Link href="/admin/categories">Add one</Link>.
            </p>
          ) : (
            <ul className="max-h-64 overflow-y-auto">
              {flat.map((cat) => (
                <li key={cat.id} style={{ paddingLeft: `${cat.depth * 1.25}rem` }}>
                  <CheckRow
                    label={cat.name}
                    checked={chosen.includes(cat.id)}
                    onChange={(e) => toggleCategory(cat.id, e.target.checked)}
                  />
                </li>
              ))}
            </ul>
          )}
          {product && product.collections.length > 0 ? (
            <p className="text-sm text-muted-foreground">
              In collections:{' '}
              {product.collections.map((col, i) => (
                <span key={col.id}>
                  {i > 0 ? ', ' : ''}
                  <Link href={`/admin/collections/${col.id}`}>{col.title}</Link>
                </span>
              ))}
              . Change them from the collection.
            </p>
          ) : null}
        </div>

        <div className={section}>
          <h2 className="text-xl font-bold">Search engines</h2>
          <Field
            label="SEO title"
            hint="Empty uses the product title."
            error={errors.seoTitle?.message}
          >
            {(c) => <TextInput {...c} {...register('seoTitle')} />}
          </Field>
          <Field label="SEO description" error={errors.seoDescription?.message}>
            {(c) => <TextArea {...c} rows={3} {...register('seoDescription')} />}
          </Field>
        </div>
      </fieldset>

      {canWrite ? (
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : product ? 'Save product' : 'Create product'}
          </Button>
          {!product ? (
            <Button asChild variant="ghost" size="lg">
              <Link href="/admin/products">Cancel</Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </form>
  )
}
