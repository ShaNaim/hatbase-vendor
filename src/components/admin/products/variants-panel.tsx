'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useAdminEnv, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import {
  buildOptions,
  diffVariant,
  fieldsOf,
  missingCombinations,
  optionsToDrafts,
  pickOptionValueIds,
  variantLabel,
  variantsLostByOptions,
  type OptionDraft,
} from '@/features/admin/product-logic'
import type { ProductDetail, Variant } from '@/features/admin/types'
import {
  newVariantSchema,
  variantFieldsOf,
  variantFormSchema,
  variantFormValues,
  type NewVariantValues,
  type VariantFormValues,
} from '@/features/admin/variant-form'
import { parsePaisa } from '@/features/admin/money'
import { formatBdt } from '@/lib/format'
import { Badge, CheckRow, ConfirmDialog, Field, Notice, Select, TextInput } from '../ui'
import { StockDialog } from './stock-dialog'

type DetailMutation = (product: ProductDetail) => void

function useProductWrites(productId: string) {
  const queryClient = useQueryClient()
  const env = useAdminEnv()
  /** Each write that answers with the whole product puts it straight into the cache. */
  const remember: DetailMutation = (p) =>
    queryClient.setQueryData(['admin', env, 'products', 'detail', productId], p)
  return { remember }
}

function OptionsEditor({ product }: { product: ProductDetail }) {
  const { can } = usePermissions()
  const { remember } = useProductWrites(product.id)
  const [drafts, setDrafts] = useState<OptionDraft[]>(() => {
    const d = optionsToDrafts(product.options)
    return d.length > 0 ? d : [{ name: '', values: '' }]
  })
  const [problem, setProblem] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ReturnType<typeof buildOptions> | null>(null)

  const save = useStaffMutation({
    mutationFn: async (options: { name: string; values: string[] }[]) =>
      (await staff.put<{ data: ProductDetail }>(`products/${product.id}/options`, { options }))
        .data,
    success: 'Options saved. Variants were updated to match.',
    invalidate: [['products', 'list'], ['dashboard']],
    onSuccess: (p) => {
      remember(p)
      setConfirm(null)
      const d = optionsToDrafts(p.options)
      setDrafts(d.length > 0 ? d : [{ name: '', values: '' }])
    },
  })

  function submit() {
    const built = buildOptions(drafts)
    if (!built.ok) return setProblem(built.error)
    setProblem(null)
    const lost = variantsLostByOptions(product.variants, built.options)
    if (lost > 0) return setConfirm(built)
    save.mutate(built.options)
  }
  const lost = confirm?.ok ? variantsLostByOptions(product.variants, confirm.options) : 0
  const editable = can('products:write')

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">
        Options such as Size or Colour. Every combination becomes a variant with its own price and
        stock. Up to 3 options.
      </p>
      <ul className="space-y-3">
        {drafts.map((d, i) => (
          <li
            key={i}
            className="grid gap-3 rounded-md border-2 border-border p-3 sm:grid-cols-[12rem_1fr_auto]"
          >
            <Field label={`Option ${i + 1} name`}>
              {(c) => (
                <TextInput
                  {...c}
                  value={d.name}
                  disabled={!editable}
                  placeholder="Size"
                  onChange={(e) =>
                    setDrafts((all) =>
                      all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                    )
                  }
                />
              )}
            </Field>
            <Field label="Values" hint="Separate with commas, such as Small, Medium, Large.">
              {(c) => (
                <TextInput
                  {...c}
                  value={d.values}
                  disabled={!editable}
                  placeholder="Small, Medium"
                  onChange={(e) =>
                    setDrafts((all) =>
                      all.map((x, j) => (j === i ? { ...x, values: e.target.value } : x)),
                    )
                  }
                />
              )}
            </Field>
            <div className="flex items-end">
              <Button
                type="button"
                variant="ghost"
                disabled={!editable}
                aria-label={`Remove option ${i + 1}`}
                onClick={() =>
                  setDrafts((all) =>
                    all.length > 1 ? all.filter((_, j) => j !== i) : [{ name: '', values: '' }],
                  )
                }
              >
                <Trash2 aria-hidden /> Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {problem ? (
        <p role="alert" className="font-semibold text-destructive">
          {problem}
        </p>
      ) : null}
      {editable ? (
        <div className="flex flex-wrap gap-3">
          {drafts.length < 3 ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setDrafts((all) => [...all, { name: '', values: '' }])}
            >
              <Plus aria-hidden /> Add an option
            </Button>
          ) : null}
          <Button type="button" disabled={save.isPending} onClick={submit}>
            {save.isPending ? 'Saving…' : 'Save options'}
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Replace variants?"
        description={`${lost} existing variant${lost === 1 ? '' : 's'} no longer match${lost === 1 ? 'es' : ''} these options and will be removed, and their stock set to zero. Variants that still match keep their price and stock.`}
        confirmLabel="Save options"
        busy={save.isPending}
        onConfirm={() => confirm?.ok && save.mutate(confirm.options)}
      />
    </div>
  )
}

function VariantCard({ product, variant }: { product: ProductDetail; variant: Variant }) {
  const { can } = usePermissions()
  const { remember } = useProductWrites(product.id)
  const [stockOpen, setStockOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const initial = useMemo(() => variantFormValues(variant), [variant])
  const form = useForm<VariantFormValues>({
    resolver: zodResolver(variantFormSchema),
    values: initial,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState } = form
  const { errors } = formState
  const label = variantLabel(variant)
  const editable = can('products:write')

  const save = useStaffMutation({
    mutationFn: async (values: VariantFormValues) => {
      const patch = diffVariant(fieldsOf(variant), variantFieldsOf(values))
      if (Object.keys(patch).length === 0) return null
      await staff.patch(`products/${product.id}/variants/${variant.id}`, patch)
      return (await staff.get<{ data: ProductDetail }>(`products/${product.id}`)).data
    },
    success: (p) => (p ? `Saved ${label}.` : 'Nothing to save: no changes.'),
    invalidate: [['products', 'list']],
    onSuccess: (p) => p && remember(p),
  })
  const remove = useStaffMutation({
    mutationFn: async () => {
      await staff.delete(`products/${product.id}/variants/${variant.id}`)
      return (await staff.get<{ data: ProductDetail }>(`products/${product.id}`)).data
    },
    success: `Deleted ${label}.`,
    invalidate: [['products', 'list'], ['dashboard']],
    onSuccess: (p) => {
      remember(p)
      setDeleteOpen(false)
    },
    onError: () => setDeleteOpen(false),
  })
  const only = product.variants.length <= 1

  return (
    <li className="rounded-md border-2 border-border p-4" data-testid="variant-card">
      <form
        onSubmit={handleSubmit((v) => save.mutate(v))}
        noValidate
        aria-label={`Variant ${label}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold">{label}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={
                variant.trackInventory && variant.stock <= variant.lowStockThreshold
                  ? 'warn'
                  : 'quiet'
              }
            >
              {variant.trackInventory ? `${variant.stock} in stock` : 'Stock not counted'}
            </Badge>
            <span className="font-semibold">{formatBdt(variant.price, 'en')}</span>
          </div>
        </div>
        <fieldset disabled={!editable} className="mt-3 min-w-0">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Price (৳)" required error={errors.price?.message}>
              {(c) => <TextInput {...c} inputMode="decimal" {...register('price')} />}
            </Field>
            <Field label="Compare-at (৳)" error={errors.compareAtPrice?.message}>
              {(c) => <TextInput {...c} inputMode="decimal" {...register('compareAtPrice')} />}
            </Field>
            <Field label="SKU" error={errors.sku?.message}>
              {(c) => <TextInput {...c} autoComplete="off" {...register('sku')} />}
            </Field>
            <Field label="Barcode" error={errors.barcode?.message}>
              {(c) => <TextInput {...c} autoComplete="off" {...register('barcode')} />}
            </Field>
            <Field label="Weight (grams)" error={errors.weightGrams?.message}>
              {(c) => <TextInput {...c} inputMode="numeric" {...register('weightGrams')} />}
            </Field>
            <Field label="Low-stock level" error={errors.lowStockThreshold?.message}>
              {(c) => <TextInput {...c} inputMode="numeric" {...register('lowStockThreshold')} />}
            </Field>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-6">
            <CheckRow label="Count stock" {...register('trackInventory')} />
            <CheckRow label="Sell when out of stock" {...register('allowBackorder')} />
          </div>
        </fieldset>
        {editable ? (
          <div className="mt-3 flex flex-wrap gap-3">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : `Save ${label}`}
            </Button>
            <Button type="button" variant="outline" onClick={() => setStockOpen(true)}>
              Adjust stock
            </Button>
            {!only ? (
              <Button type="button" variant="ghost" onClick={() => setDeleteOpen(true)}>
                <Trash2 aria-hidden /> Delete
              </Button>
            ) : null}
          </div>
        ) : null}
      </form>
      <StockDialog
        open={stockOpen}
        onOpenChange={setStockOpen}
        variant={{ id: variant.id, label, stock: variant.stock }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${label}?`}
        description="Its stock is set to zero and it can no longer be bought. You can add the combination back later."
        confirmLabel="Delete variant"
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </li>
  )
}

function AddVariant({ product }: { product: ProductDetail }) {
  const { remember } = useProductWrites(product.id)
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const form = useForm<NewVariantValues>({
    resolver: zodResolver(newVariantSchema),
    defaultValues: { price: '', sku: '' },
  })
  const { register, handleSubmit, formState, reset } = form
  const { errors } = formState
  const add = useStaffMutation({
    mutationFn: async (values: NewVariantValues) => {
      const ids = pickOptionValueIds(product, chosen) as string[]
      await staff.post(`products/${product.id}/variants`, {
        optionValueIds: ids,
        price: parsePaisa(values.price) as number,
        ...(values.sku ? { sku: values.sku } : {}),
      })
      return (await staff.get<{ data: ProductDetail }>(`products/${product.id}`)).data
    },
    success: 'Variant added.',
    invalidate: [['products', 'list']],
    onSuccess: (p) => {
      remember(p)
      reset()
      setChosen({})
    },
  })
  return (
    <form
      noValidate
      aria-label="Add a variant"
      onSubmit={handleSubmit((v) => {
        if (!pickOptionValueIds(product, chosen))
          return setProblem('Choose a value for every option.')
        setProblem(null)
        add.mutate(v)
      })}
      className="space-y-3 rounded-md border-2 border-dashed border-border p-4"
    >
      <h3 className="text-lg font-bold">Add a missing combination</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        {product.options.map((o) => (
          <Field key={o.id} label={o.name}>
            {(c) => (
              <Select
                {...c}
                value={chosen[o.id] ?? ''}
                onChange={(e) => setChosen((all) => ({ ...all, [o.id]: e.target.value }))}
              >
                <option value="">Choose…</option>
                {o.values.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.value}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ))}
        <Field label="Price (৳)" required error={errors.price?.message}>
          {(c) => <TextInput {...c} inputMode="decimal" {...register('price')} />}
        </Field>
        <Field label="SKU" error={errors.sku?.message}>
          {(c) => <TextInput {...c} {...register('sku')} />}
        </Field>
      </div>
      {problem ? (
        <p role="alert" className="font-semibold text-destructive">
          {problem}
        </p>
      ) : null}
      <Button type="submit" variant="outline" disabled={add.isPending}>
        {add.isPending ? 'Adding…' : 'Add variant'}
      </Button>
    </form>
  )
}

function SimpleStock({ product }: { product: ProductDetail }) {
  const { can } = usePermissions()
  const [open, setOpen] = useState(false)
  const only = product.variants[0]
  return (
    <div className="space-y-3">
      <Notice>
        This product has one price ({formatBdt(product.price ?? 0, 'en')}) and {product.stock ?? 0}{' '}
        in stock; edit them above. Add options to sell it in sizes or colours.
      </Notice>
      {only && can('products:write') ? (
        <>
          <Button type="button" variant="outline" onClick={() => setOpen(true)}>
            Adjust stock
          </Button>
          <StockDialog
            open={open}
            onOpenChange={setOpen}
            variant={{ id: only.id, label: product.title, stock: only.stock }}
          />
        </>
      ) : null}
    </div>
  )
}

/** Options and variants of one product. Options come first because they decide the variants. */
export function VariantsPanel({ product }: { product: ProductDetail }) {
  const { can } = usePermissions()
  const hasOptions = product.options.length > 0
  const variants = [...product.variants].sort((a, b) => a.position - b.position)
  const missing = missingCombinations(product)
  return (
    <section
      aria-labelledby="variants-h"
      className="space-y-5 rounded-md border-2 border-border p-4"
    >
      <h2 id="variants-h" className="text-xl font-bold">
        Options and variants
      </h2>
      <OptionsEditor key={product.updatedAt} product={product} />
      {hasOptions ? (
        <>
          <h3 className="text-lg font-bold">Variants ({product.variants.length})</h3>
          <ul className="space-y-4">
            {variants.map((v) => (
              <VariantCard key={`${v.id}:${v.updatedAt}`} product={product} variant={v} />
            ))}
          </ul>
          {missing > 0 && can('products:write') ? <AddVariant product={product} /> : null}
        </>
      ) : (
        <SimpleStock product={product} />
      )}
    </section>
  )
}
