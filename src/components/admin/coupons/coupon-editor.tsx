'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueries } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { flattenCategories } from '@/features/admin/category-logic'
import {
  COUPON_TYPES,
  MAX_COUPON_REFS,
  couponFormValues,
  couponSchema,
  emptyCouponForm,
  toCouponBody,
  type CouponFormValues,
} from '@/features/admin/coupon-form'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { useKey, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useCategoryTree, useCoupon, useProducts } from '@/features/admin/queries'
import type { CouponRow, ProductDetail } from '@/features/admin/types'
import { CheckRow, ErrorPanel, Field, Loading, Notice, PageHeader, Select, TextInput } from '../ui'
import { PlanGate } from './coupon-list'

function ProductTitle({ id }: { id: string }) {
  const key = useKey()
  const [q] = useQueries({
    queries: [
      {
        queryKey: key('products', 'detail', id),
        queryFn: async () => (await staff.get<{ data: ProductDetail }>(`products/${id}`)).data,
      },
    ],
  })
  return <>{q.data?.title ?? 'A product'}</>
}

function ProductPicker({
  value,
  onChange,
  disabled,
  error,
}: {
  value: string[]
  onChange: (ids: string[]) => void
  disabled: boolean
  error?: string | undefined
}) {
  const [term, setTerm] = useState('')
  const results = useProducts({ q: term.trim(), status: '', categoryId: '', lowStock: '' })
  const rows = (results.data?.pages[0]?.data ?? []).slice(0, 8)
  return (
    <div className="space-y-3">
      <Field label="Find a product" hint="Type part of a name, then press Add." error={error}>
        {(c) => (
          <TextInput
            {...c}
            type="search"
            autoComplete="off"
            value={term}
            disabled={disabled}
            onChange={(e) => setTerm(e.target.value)}
          />
        )}
      </Field>
      <ul
        className="divide-y divide-border rounded-md border-2 border-border"
        aria-label="Matching products"
      >
        {rows.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 p-2">
            <span className="min-w-0 truncate">{p.title}</span>
            <Button
              type="button"
              variant="outline"
              disabled={disabled || value.includes(p.id) || value.length >= MAX_COUPON_REFS}
              aria-label={`Add ${p.title}`}
              onClick={() => onChange([...value, p.id])}
            >
              {value.includes(p.id) ? 'Added' : 'Add'}
            </Button>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="p-2 text-muted-foreground">No products found.</li>
        ) : null}
      </ul>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Chosen products">
          {value.map((id) => (
            <li key={id} className="inline-flex items-center gap-1 rounded-full bg-surface pl-3">
              <span>
                <ProductTitle id={id} />
              </span>
              <button
                type="button"
                disabled={disabled}
                aria-label="Remove this product"
                className="inline-flex size-11 items-center justify-center rounded-full"
                onClick={() => onChange(value.filter((x) => x !== id))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function CouponForm({ coupon }: { coupon?: CouponRow }) {
  const router = useRouter()
  const { can } = usePermissions()
  const tree = useCategoryTree()
  const form = useForm<CouponFormValues>({
    resolver: zodResolver(couponSchema),
    ...(coupon ? { values: couponFormValues(coupon) } : { defaultValues: emptyCouponForm }),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, control, setValue, setError } = form
  const { errors } = formState
  const type = useWatch({ control, name: 'type' })
  const appliesTo = useWatch({ control, name: 'appliesTo' })
  const productIds = useWatch({ control, name: 'productIds' })
  const categoryIds = useWatch({ control, name: 'categoryIds' })
  const writable = can('coupons:write')

  const save = useStaffMutation({
    mutationFn: (v: CouponFormValues) =>
      coupon
        ? staff.patch<{ data: CouponRow }>(`coupons/${coupon.id}`, toCouponBody(v))
        : staff.post<{ data: CouponRow }>('coupons', toCouponBody(v)),
    success: (d) => (coupon ? `Coupon ${d.data.code} saved.` : `Coupon ${d.data.code} created.`),
    invalidate: [['coupons']],
    onSuccess: () => router.push('/admin/coupons'),
    onError: (e) => {
      if (e instanceof HaatbaseError && e.code === 'COUPON_CODE_TAKEN')
        setError(
          'code',
          { message: 'Another coupon already uses this code.' },
          { shouldFocus: true },
        )
    },
  })

  const categories = flattenCategories(tree.data ?? [])
  return (
    <form
      noValidate
      aria-label={coupon ? 'Edit coupon' : 'New coupon'}
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-6"
    >
      <fieldset disabled={!writable} className="min-w-0 space-y-5">
        <Field
          label="Code"
          required
          hint="What shoppers type. Letters, digits, dashes and underscores."
          error={errors.code?.message}
        >
          {(c) => (
            <TextInput
              {...c}
              autoComplete="off"
              spellCheck={false}
              className="font-mono uppercase"
              {...register('code')}
            />
          )}
        </Field>
        <Field label="Discount type" required>
          {(c) => (
            <Select {...c} {...register('type')}>
              {COUPON_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {type === 'percentage' ? (
          <>
            <Field
              label="Percentage off (%)"
              required
              hint="Like 10 or 12.5."
              error={errors.percent?.message}
            >
              {(c) => (
                <TextInput {...c} inputMode="decimal" autoComplete="off" {...register('percent')} />
              )}
            </Field>
            <Field
              label="Largest discount (৳)"
              hint="Optional cap, in taka."
              error={errors.maxDiscount?.message}
            >
              {(c) => (
                <TextInput
                  {...c}
                  inputMode="decimal"
                  autoComplete="off"
                  {...register('maxDiscount')}
                />
              )}
            </Field>
          </>
        ) : null}
        {type === 'fixed' ? (
          <Field
            label="Amount off (৳)"
            required
            hint="In taka, like 100 or 99.50."
            error={errors.amount?.message}
          >
            {(c) => (
              <TextInput {...c} inputMode="decimal" autoComplete="off" {...register('amount')} />
            )}
          </Field>
        ) : null}
        {type === 'free_shipping' ? (
          <Notice>Shoppers who use this code pay no delivery charge.</Notice>
        ) : null}
        <Field
          label="Minimum order (৳)"
          hint="Optional. The cart must reach this before the code works."
          error={errors.minSubtotal?.message}
        >
          {(c) => (
            <TextInput {...c} inputMode="decimal" autoComplete="off" {...register('minSubtotal')} />
          )}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Starts"
            hint="Bangladesh time. Empty means now."
            error={errors.startsAt?.message}
          >
            {(c) => <TextInput {...c} type="datetime-local" {...register('startsAt')} />}
          </Field>
          <Field
            label="Ends"
            hint="Bangladesh time. Empty means never."
            error={errors.endsAt?.message}
          >
            {(c) => <TextInput {...c} type="datetime-local" {...register('endsAt')} />}
          </Field>
          <Field label="Total uses" hint="Empty means no limit." error={errors.usageLimit?.message}>
            {(c) => (
              <TextInput
                {...c}
                inputMode="numeric"
                autoComplete="off"
                {...register('usageLimit')}
              />
            )}
          </Field>
          <Field
            label="Uses per customer"
            hint="Empty means no limit."
            error={errors.perCustomerLimit?.message}
          >
            {(c) => (
              <TextInput
                {...c}
                inputMode="numeric"
                autoComplete="off"
                {...register('perCustomerLimit')}
              />
            )}
          </Field>
        </div>
        <Field label="Applies to">
          {(c) => (
            <Select {...c} {...register('appliesTo')}>
              <option value="all">Everything in the cart</option>
              <option value="products">Chosen products</option>
              <option value="categories">Chosen categories</option>
            </Select>
          )}
        </Field>
        {appliesTo === 'products' ? (
          <ProductPicker
            value={productIds}
            disabled={!writable}
            error={errors.productIds?.message}
            onChange={(ids) =>
              setValue('productIds', ids, { shouldValidate: true, shouldDirty: true })
            }
          />
        ) : null}
        {appliesTo === 'categories' ? (
          <fieldset
            className="rounded-md border-2 border-border p-3"
            aria-describedby={errors.categoryIds ? 'cat-err' : undefined}
          >
            <legend className="px-1 font-semibold">Categories (subcategories are included)</legend>
            {tree.isPending ? <Loading /> : null}
            {categories.map((cat) => (
              <CheckRow
                key={cat.id}
                label={cat.label}
                checked={categoryIds.includes(cat.id)}
                onChange={(e) =>
                  setValue(
                    'categoryIds',
                    e.target.checked
                      ? [...categoryIds, cat.id]
                      : categoryIds.filter((x) => x !== cat.id),
                    { shouldValidate: true, shouldDirty: true },
                  )
                }
              />
            ))}
            {errors.categoryIds ? (
              <p id="cat-err" className="text-sm font-semibold text-destructive">
                {errors.categoryIds.message}
              </p>
            ) : null}
          </fieldset>
        ) : null}
        <Field label="Status">
          {(c) => (
            <Select {...c} {...register('status')}>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </Select>
          )}
        </Field>
      </fieldset>
      {!writable ? <Notice>Your role cannot change coupons.</Notice> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!writable || save.isPending}>
          {save.isPending ? 'Saving…' : coupon ? 'Save coupon' : 'Create coupon'}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/admin/coupons">Cancel</Link>
        </Button>
      </div>
    </form>
  )
}

export function CouponCreate() {
  return (
    <PlanGate>
      <PageHeader title="New coupon" />
      <CouponForm />
    </PlanGate>
  )
}

export function CouponEditor({ id }: { id: string }) {
  const query = useCoupon(id)
  return (
    <PlanGate>
      <p className="mb-2">
        <Link href="/admin/coupons" className="inline-flex min-h-11 items-center">
          ← All coupons
        </Link>
      </p>
      {query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Loading text="Loading the coupon…" />
      ) : (
        <>
          <PageHeader
            title={query.data.code}
            description={`Used ${query.data.usedCount} times so far.`}
          />
          <CouponForm coupon={query.data} />
        </>
      )}
    </PlanGate>
  )
}
