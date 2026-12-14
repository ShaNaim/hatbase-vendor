'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useEntitlements, useKey, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { moveItem } from '@/features/admin/product-logic'
import { useProducts } from '@/features/admin/queries'
import {
  collectionFormSchema,
  collectionFormValues,
  toCollectionBody,
  type CollectionFormValues,
} from '@/features/admin/taxonomy-form'
import type { CollectionRow, Page, ProductRow } from '@/features/admin/types'
import {
  ConfirmDialog,
  ErrorPanel,
  Field,
  LoadMore,
  Loading,
  Notice,
  PageHeader,
  TextArea,
  TextInput,
} from '../ui'

type Member = Pick<ProductRow, 'id' | 'title' | 'slug' | 'status'>

const MAX_MEMBER_PAGES = 5

function DetailsForm({ collection }: { collection: CollectionRow }) {
  const { plan } = useEntitlements()
  const { can } = usePermissions()
  const multiLanguage = plan.has('multi_language.enabled')
  const form = useForm<CollectionFormValues>({
    resolver: zodResolver(collectionFormSchema),
    values: collectionFormValues(collection),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState } = form
  const { errors } = formState
  const save = useStaffMutation({
    mutationFn: (v: CollectionFormValues) =>
      staff.patch(`collections/${collection.id}`, toCollectionBody(v, multiLanguage, collection)),
    success: 'Collection saved.',
    invalidate: [['collections']],
  })
  const editable = can('categories:write')
  return (
    <form
      onSubmit={handleSubmit((v) => save.mutate(v))}
      noValidate
      aria-label="Collection details"
      className="space-y-4 rounded-md border-2 border-border p-4"
    >
      <h2 className="text-xl font-bold">Details</h2>
      <fieldset disabled={!editable} className="min-w-0 space-y-4">
        <Field label="Title" required error={errors.title?.message}>
          {(c) => <TextInput {...c} autoComplete="off" {...register('title')} />}
        </Field>
        <Field label="Web address (slug)" error={errors.slug?.message}>
          {(c) => <TextInput {...c} autoComplete="off" spellCheck={false} {...register('slug')} />}
        </Field>
        <Field label="Description" error={errors.description?.message}>
          {(c) => <TextArea {...c} rows={3} {...register('description')} />}
        </Field>
        <Field label="Sort position" hint="Lower numbers come first." error={errors.sort?.message}>
          {(c) => <TextInput {...c} inputMode="numeric" {...register('sort')} />}
        </Field>
        {multiLanguage ? (
          <>
            <Field label="Title in Bengali" error={errors.bnTitle?.message}>
              {(c) => <TextInput {...c} lang="bn" {...register('bnTitle')} />}
            </Field>
            <Field label="Description in Bengali" error={errors.bnDescription?.message}>
              {(c) => <TextArea {...c} lang="bn" rows={2} {...register('bnDescription')} />}
            </Field>
          </>
        ) : null}
      </fieldset>
      {editable ? (
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save details'}
        </Button>
      ) : null}
    </form>
  )
}

/** Everything now in the collection. The API has no member list, so it is read as a filtered product list. */
function useMembers(collectionId: string) {
  const key = useKey()
  return useQuery({
    queryKey: key('collections', 'members', collectionId),
    queryFn: async () => {
      const rows: Member[] = []
      let cursor = ''
      for (let i = 0; i < MAX_MEMBER_PAGES; i++) {
        const page = await staff.get<Page<ProductRow>>('products', {
          collectionId,
          limit: 100,
          cursor,
        })
        rows.push(
          ...page.data.map((p) => ({ id: p.id, title: p.title, slug: p.slug, status: p.status })),
        )
        if (!page.pageInfo.hasMore || !page.pageInfo.nextCursor) return { rows, complete: true }
        cursor = page.pageInfo.nextCursor
      }
      return { rows, complete: false }
    },
  })
}

function ProductPicker({ collection }: { collection: CollectionRow }) {
  const { can } = usePermissions()
  const members = useMembers(collection.id)
  const [chosen, setChosen] = useState<Member[] | null>(null)
  const [seen, setSeen] = useState(members.data)
  if (seen !== members.data) {
    setSeen(members.data)
    setChosen(members.data ? members.data.rows : null)
  }
  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 350)
    return () => clearTimeout(t)
  }, [typed])
  const filters = useMemo(() => ({ q, status: '', categoryId: '', lowStock: '' }), [q])
  const results = useProducts(filters)
  const found = results.data?.pages.flatMap((p) => p.data) ?? []

  const save = useStaffMutation({
    mutationFn: (ids: string[]) =>
      staff.put(`collections/${collection.id}/products`, { productIds: ids }),
    success: 'Collection products saved.',
    invalidate: [['collections', 'members'], ['products']],
  })
  const editable = can('categories:write')
  const list = chosen ?? []
  const inSet = new Set(list.map((m) => m.id))
  const changed =
    members.data !== undefined &&
    JSON.stringify(list.map((m) => m.id)) !== JSON.stringify(members.data.rows.map((m) => m.id))

  if (members.isError)
    return <ErrorPanel error={members.error} onRetry={() => void members.refetch()} />
  if (members.isPending) return <Loading text="Loading the collection's products…" />

  return (
    <section
      aria-labelledby="members-h"
      className="space-y-4 rounded-md border-2 border-border p-4"
    >
      <h2 id="members-h" className="text-xl font-bold">
        Products in this collection ({list.length})
      </h2>
      {!members.data.complete ? (
        <Notice>Only the first {MAX_MEMBER_PAGES * 100} members are shown here.</Notice>
      ) : null}
      {list.length === 0 ? (
        <p className="text-muted-foreground">No products yet. Search below and add some.</p>
      ) : (
        <ol
          className="divide-y divide-border rounded-md border-2 border-border"
          data-testid="collection-members"
        >
          {list.map((m, i) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 p-2">
              <span className="min-w-0 truncate font-semibold">{m.title}</span>
              {editable ? (
                <span className="flex">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={i === 0}
                    aria-label={`Move ${m.title} up`}
                    onClick={() => setChosen(moveItem(list, i, i - 1))}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={i === list.length - 1}
                    aria-label={`Move ${m.title} down`}
                    onClick={() => setChosen(moveItem(list, i, i + 1))}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${m.title} from the collection`}
                    onClick={() => setChosen(list.filter((x) => x.id !== m.id))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
      {editable ? (
        <>
          <Button
            type="button"
            disabled={!changed || save.isPending}
            onClick={() => save.mutate(list.map((m) => m.id))}
          >
            {save.isPending ? 'Saving…' : changed ? 'Save products' : 'Products saved'}
          </Button>
          <div className="space-y-3 border-t-2 border-border pt-4">
            <h3 className="text-lg font-bold">Add products</h3>
            <Field label="Search products" hint="Title or SKU">
              {(c) => (
                <TextInput
                  {...c}
                  type="search"
                  autoComplete="off"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                />
              )}
            </Field>
            {results.isError ? (
              <ErrorPanel error={results.error} onRetry={() => void results.refetch()} />
            ) : results.isPending ? (
              <Loading />
            ) : found.length === 0 ? (
              <p className="text-muted-foreground">No products match.</p>
            ) : (
              <>
                <ul
                  className="divide-y divide-border rounded-md border-2 border-border"
                  aria-label="Search results"
                >
                  {found.map((p) => (
                    <li
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2"
                    >
                      <span className="min-w-0 truncate">
                        {p.title}{' '}
                        <span className="text-sm text-muted-foreground">({p.status})</span>
                      </span>
                      {inSet.has(p.id) ? (
                        <span className="px-3 text-sm font-semibold text-muted-foreground">
                          Added
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          aria-label={`Add ${p.title}`}
                          onClick={() =>
                            setChosen([
                              ...list,
                              { id: p.id, title: p.title, slug: p.slug, status: p.status },
                            ])
                          }
                        >
                          <Plus aria-hidden /> Add
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                <LoadMore
                  noun="products"
                  shown={found.length}
                  hasMore={!!results.hasNextPage}
                  loading={results.isFetchingNextPage}
                  onMore={() => void results.fetchNextPage()}
                />
              </>
            )}
          </div>
        </>
      ) : null}
    </section>
  )
}

export function CollectionEditor({ id }: { id: string }) {
  const router = useRouter()
  const { can } = usePermissions()
  const key = useKey()
  const query = useQuery({
    queryKey: key('collections', 'detail', id),
    queryFn: async () => (await staff.get<{ data: CollectionRow }>(`collections/${id}`)).data,
  })
  const [confirm, setConfirm] = useState(false)
  const remove = useStaffMutation({
    mutationFn: () => staff.delete(`collections/${id}`),
    success: 'Collection deleted.',
    invalidate: [['collections'], ['products']],
    onSuccess: () => router.push('/admin/collections'),
    onError: () => setConfirm(false),
  })
  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading text="Loading collection…" />
  const c = query.data
  return (
    <div className="space-y-6">
      <p>
        <Link href="/admin/collections">← All collections</Link>
      </p>
      <PageHeader title={c.title}>
        <Button asChild variant="outline">
          <Link href={`/en/collection/${c.slug}`} target="_blank" rel="noreferrer">
            View in shop<span className="sr-only"> (opens in a new tab)</span>
          </Link>
        </Button>
      </PageHeader>
      <DetailsForm collection={c} />
      <ProductPicker collection={c} />
      {can('categories:write') ? (
        <section aria-labelledby="del-h" className="rounded-md border-2 border-destructive p-4">
          <h2 id="del-h" className="text-xl font-bold">
            Delete collection
          </h2>
          <p className="mt-1 text-muted-foreground">
            The products stay in the shop; only the group is removed.
          </p>
          <Button
            type="button"
            className="mt-3 bg-destructive hover:bg-destructive/90"
            onClick={() => setConfirm(true)}
          >
            Delete this collection
          </Button>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={`Delete ${c.title}?`}
            description="This cannot be undone."
            confirmLabel="Delete collection"
            busy={remove.isPending}
            onConfirm={() => remove.mutate(undefined)}
          />
        </section>
      ) : null}
    </div>
  )
}
