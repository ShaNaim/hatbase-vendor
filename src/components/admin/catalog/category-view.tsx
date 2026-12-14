'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { parentChoices } from '@/features/admin/category-logic'
import { useEntitlements, usePermissions, useStaffMutation, useUsage } from '@/features/admin/hooks'
import { useCategoryTree } from '@/features/admin/queries'
import { slugify } from '@/features/admin/product-logic'
import {
  categoryFormSchema,
  categoryFormValues,
  emptyCategoryForm,
  toCategoryBody,
  type CategoryFormValues,
} from '@/features/admin/taxonomy-form'
import type { CategoryNode } from '@/features/admin/types'
import {
  ConfirmDialog,
  EmptyState,
  ErrorPanel,
  Field,
  Loading,
  Modal,
  PageHeader,
  Select,
  TextArea,
  TextInput,
} from '../ui'

type Editing = { node?: CategoryNode; parentId?: string } | null

function CategoryDialog({
  editing,
  tree,
  onClose,
}: {
  editing: NonNullable<Editing>
  tree: CategoryNode[]
  onClose: () => void
}) {
  const { plan } = useEntitlements()
  const multiLanguage = plan.has('multi_language.enabled')
  const node = editing.node
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: node ? categoryFormValues(node) : emptyCategoryForm(editing.parentId),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, setValue } = form
  const { errors, dirtyFields } = formState
  const choices = useMemo(() => parentChoices(tree, node?.id), [tree, node?.id])
  const save = useStaffMutation({
    mutationFn: async (values: CategoryFormValues) => {
      const body = toCategoryBody(values, multiLanguage, node)
      return node ? staff.patch(`categories/${node.id}`, body) : staff.post('categories', body)
    },
    success: node ? 'Category saved.' : 'Category created.',
    invalidate: [['categories'], ['products', 'list']],
    onSuccess: onClose,
  })
  return (
    <form
      onSubmit={handleSubmit((v) => save.mutate(v))}
      noValidate
      aria-label={node ? 'Edit category' : 'New category'}
      className="space-y-4"
    >
      <Field label="Name" required error={errors.name?.message}>
        {(c) => (
          <TextInput
            {...c}
            autoComplete="off"
            {...register('name', {
              onChange: (e) => {
                if (!node && !dirtyFields.slug) setValue('slug', slugify(e.target.value))
              },
            })}
          />
        )}
      </Field>
      <Field
        label="Web address (slug)"
        hint="Empty makes one from the name."
        error={errors.slug?.message}
      >
        {(c) => <TextInput {...c} autoComplete="off" spellCheck={false} {...register('slug')} />}
      </Field>
      <Field
        label="Parent category"
        hint="Choose none for a top-level category. Up to 5 levels."
        error={errors.parentId?.message}
      >
        {(c) => (
          <Select {...c} {...register('parentId')}>
            <option value="">None (top level)</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Description" error={errors.description?.message}>
        {(c) => <TextArea {...c} rows={3} {...register('description')} />}
      </Field>
      <Field label="Sort position" hint="Lower numbers come first." error={errors.sort?.message}>
        {(c) => <TextInput {...c} inputMode="numeric" {...register('sort')} />}
      </Field>
      {multiLanguage ? (
        <fieldset className="space-y-4 rounded-md border-2 border-border p-3">
          <legend className="px-1 font-bold">Bengali (বাংলা)</legend>
          <Field label="Name in Bengali" error={errors.bnName?.message}>
            {(c) => <TextInput {...c} lang="bn" {...register('bnName')} />}
          </Field>
          <Field label="Description in Bengali" error={errors.bnDescription?.message}>
            {(c) => <TextArea {...c} lang="bn" rows={2} {...register('bnDescription')} />}
          </Field>
        </fieldset>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : node ? 'Save category' : 'Create category'}
        </Button>
      </div>
    </form>
  )
}

function Branch({
  nodes,
  depth,
  canWrite,
  onEdit,
  onDelete,
}: {
  nodes: CategoryNode[]
  depth: number
  canWrite: boolean
  onEdit: (e: Editing) => void
  onDelete: (n: CategoryNode) => void
}) {
  return (
    <ul
      className={
        depth === 0
          ? 'divide-y divide-border rounded-md border-2 border-border'
          : 'border-l-2 border-border pl-3'
      }
    >
      {nodes.map((n) => (
        <li key={n.id} className={depth === 0 ? 'p-3' : 'py-2'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="font-bold">{n.name}</span>{' '}
              <span className="text-sm text-muted-foreground">/{n.slug}</span>
            </div>
            {canWrite ? (
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Edit ${n.name}`}
                  onClick={() => onEdit({ node: n })}
                >
                  <Pencil aria-hidden /> Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Add a subcategory to ${n.name}`}
                  onClick={() => onEdit({ parentId: n.id })}
                >
                  <Plus aria-hidden /> Sub
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Delete ${n.name}`}
                  onClick={() => onDelete(n)}
                >
                  <Trash2 aria-hidden /> Delete
                </Button>
              </div>
            ) : null}
          </div>
          {n.children && n.children.length > 0 ? (
            <Branch
              nodes={n.children}
              depth={depth + 1}
              canWrite={canWrite}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ) : null}
        </li>
      ))}
    </ul>
  )
}

export function CategoryView() {
  const { can } = usePermissions()
  const tree = useCategoryTree()
  const usage = useUsage()
  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<CategoryNode | null>(null)
  const remove = useStaffMutation({
    mutationFn: (n: CategoryNode) => staff.delete(`categories/${n.id}`),
    success: 'Category deleted.',
    invalidate: [['categories'], ['products', 'list']],
    onSuccess: () => setDeleting(null),
    onError: () => setDeleting(null),
  })
  const used = usage.data?.data.find((r) => r.key === 'categories.max')
  const canWrite = can('categories:write')
  return (
    <div>
      <PageHeader
        title="Categories"
        description={
          used?.tracked && used.used !== null
            ? `${used.used} of ${used.limit} categories used on your plan.`
            : undefined
        }
      >
        {canWrite ? (
          <Button type="button" onClick={() => setEditing({})}>
            <Plus aria-hidden /> New category
          </Button>
        ) : null}
      </PageHeader>
      {tree.isError ? (
        <ErrorPanel error={tree.error} onRetry={() => void tree.refetch()} />
      ) : tree.isPending ? (
        <Loading text="Loading categories…" />
      ) : tree.data.length === 0 ? (
        <EmptyState title="No categories yet.">
          Categories group products in the shop menu.
        </EmptyState>
      ) : (
        <Branch
          nodes={tree.data}
          depth={0}
          canWrite={canWrite}
          onEdit={setEditing}
          onDelete={setDeleting}
        />
      )}
      <Modal
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing?.node ? `Edit ${editing.node.name}` : 'New category'}
      >
        {editing ? (
          <CategoryDialog
            editing={editing}
            tree={tree.data ?? []}
            onClose={() => setEditing(null)}
          />
        ) : null}
      </Modal>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? 'category'}?`}
        description="Products stay, but lose this category. A category with subcategories cannot be deleted until they are moved or deleted."
        confirmLabel="Delete category"
        busy={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  )
}
