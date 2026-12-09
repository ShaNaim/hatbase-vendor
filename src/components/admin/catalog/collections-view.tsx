'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useEntitlements, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useCollections } from '@/features/admin/queries'
import { slugify } from '@/features/admin/product-logic'
import {
  collectionFormSchema,
  emptyCollectionForm,
  toCollectionBody,
  type CollectionFormValues,
} from '@/features/admin/taxonomy-form'
import type { CollectionRow } from '@/features/admin/types'
import {
  ConfirmDialog,
  EmptyState,
  ErrorPanel,
  Field,
  Loading,
  Modal,
  PageHeader,
  TextArea,
  TextInput,
} from '../ui'

/** Create form; editing happens on the collection's own page next to its products. */
export function NewCollectionForm({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const { plan } = useEntitlements()
  const multiLanguage = plan.has('multi_language.enabled')
  const form = useForm<CollectionFormValues>({
    resolver: zodResolver(collectionFormSchema),
    defaultValues: emptyCollectionForm,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, setValue } = form
  const { errors, dirtyFields } = formState
  const create = useStaffMutation({
    mutationFn: async (v: CollectionFormValues) =>
      (await staff.post<{ data: CollectionRow }>('collections', toCollectionBody(v, multiLanguage)))
        .data,
    success: (c) => `Created ${c.title}. Now choose its products.`,
    invalidate: [['collections']],
    onSuccess: (c) => router.push(`/admin/collections/${c.id}`),
  })
  return (
    <form
      onSubmit={handleSubmit((v) => create.mutate(v))}
      noValidate
      aria-label="New collection"
      className="space-y-4"
    >
      <Field label="Title" required error={errors.title?.message}>
        {(c) => (
          <TextInput
            {...c}
            autoComplete="off"
            {...register('title', {
              onChange: (e) => {
                if (!dirtyFields.slug) setValue('slug', slugify(e.target.value))
              },
            })}
          />
        )}
      </Field>
      <Field
        label="Web address (slug)"
        hint="Empty makes one from the title."
        error={errors.slug?.message}
      >
        {(c) => <TextInput {...c} autoComplete="off" spellCheck={false} {...register('slug')} />}
      </Field>
      <Field label="Description" error={errors.description?.message}>
        {(c) => <TextArea {...c} rows={3} {...register('description')} />}
      </Field>
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Creating…' : 'Create collection'}
        </Button>
      </div>
    </form>
  )
}

export function CollectionsView() {
  const { can } = usePermissions()
  const list = useCollections()
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<CollectionRow | null>(null)
  const remove = useStaffMutation({
    mutationFn: (c: CollectionRow) => staff.delete(`collections/${c.id}`),
    success: 'Collection deleted.',
    invalidate: [['collections'], ['products', 'list']],
    onSuccess: () => setDeleting(null),
    onError: () => setDeleting(null),
  })
  const canWrite = can('categories:write')
  return (
    <div>
      <PageHeader
        title="Collections"
        description="Hand-picked groups of products, such as Gifts or New arrivals."
      >
        {canWrite ? (
          <Button type="button" onClick={() => setCreating(true)}>
            <Plus aria-hidden /> New collection
          </Button>
        ) : null}
      </PageHeader>
      {list.isError ? (
        <ErrorPanel error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading text="Loading collections…" />
      ) : list.data.length === 0 ? (
        <EmptyState title="No collections yet." />
      ) : (
        <ul
          className="divide-y divide-border rounded-md border-2 border-border"
          aria-label="Collections"
        >
          {list.data.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <Link href={`/admin/collections/${c.id}`} className="block min-h-11 py-2 font-bold">
                  {c.title}
                </Link>
                <p className="text-sm text-muted-foreground">/{c.slug}</p>
              </div>
              {canWrite ? (
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Delete ${c.title}`}
                  onClick={() => setDeleting(c)}
                >
                  <Trash2 aria-hidden /> Delete
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <Modal open={creating} onOpenChange={setCreating} title="New collection">
        {creating ? <NewCollectionForm onClose={() => setCreating(false)} /> : null}
      </Modal>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.title ?? 'collection'}?`}
        description="The products stay in the shop; only the group is removed."
        confirmLabel="Delete collection"
        busy={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  )
}
