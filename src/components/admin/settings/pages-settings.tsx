'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useEntitlements, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { usePage, usePages } from '@/features/admin/settings-queries'
import {
  emptyPage,
  pageFormValues,
  pageSchema,
  slugify,
  toPageBody,
  type PageFormValues,
} from '@/features/admin/settings-pages'
import { HaatbaseError } from '@/lib/haatbase/errors'
import type { PageRow } from '@/features/admin/types'
import { formatDateTime } from '@/lib/format'
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  ErrorPanel,
  Field,
  LoadMore,
  Loading,
  Notice,
  Select,
  TextArea,
  TextInput,
} from '../ui'

/** A plan with no custom pages gets a note; the API still decides (`402` at the limit). */
function usePagesPlan() {
  const { plan, isError } = useEntitlements()
  const max = plan.value('custom_pages.max')
  // If the plan cannot be read, show the page and let the API have the last word.
  return { ready: plan.ready || isError, none: typeof max === 'number' && max === 0 }
}

export function PagesList() {
  const planInfo = usePagesPlan()
  // Wait for the plan, so a plan without pages never makes the call.
  if (!planInfo.ready) return <Loading text="Checking your plan…" />
  if (planInfo.none)
    return <Notice>Custom pages are not part of your plan. A bigger plan includes them.</Notice>
  return <PagesRows />
}

function PagesRows() {
  const { can } = usePermissions()
  const list = usePages()
  const [deleting, setDeleting] = useState<PageRow | null>(null)
  const remove = useStaffMutation({
    mutationFn: (p: PageRow) => staff.delete(`pages/${p.id}`),
    success: (_d, p) => `Page "${p.title}" deleted.`,
    invalidate: [['settings', 'pages']],
    onSuccess: () => setDeleting(null),
    onError: () => setDeleting(null),
  })
  const writable = can('store:write')
  const rows = list.data?.pages.flatMap((p) => p.data) ?? []
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground">
          Pages like &ldquo;Our story&rdquo;. Published pages appear in the shop&apos;s footer.
        </p>
        {writable ? (
          <Button asChild>
            <Link href="/admin/settings/pages/new">
              <Plus aria-hidden /> New page
            </Link>
          </Button>
        ) : null}
      </div>
      {list.isError ? (
        <ErrorPanel error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading text="Loading the pages…" />
      ) : rows.length === 0 ? (
        <EmptyState title="No custom pages yet" />
      ) : (
        <ul className="divide-y divide-border rounded-md border-2 border-border">
          {rows.map((p) => (
            <li key={p.id} data-testid="page-row" className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <Link href={`/admin/settings/pages/${p.id}`} className="font-semibold">
                  {p.title}
                </Link>
                <p className="text-sm text-muted-foreground">
                  /pages/{p.slug} · updated {formatDateTime(p.updatedAt, 'en')}
                </p>
              </div>
              <Badge tone={p.status === 'published' ? 'good' : 'quiet'}>
                {p.status === 'published' ? 'Published' : 'Draft'}
              </Badge>
              {writable ? (
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Delete ${p.title}`}
                  onClick={() => setDeleting(p)}
                >
                  Delete
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {list.hasNextPage || rows.length > 0 ? (
        <LoadMore
          shown={rows.length}
          hasMore={!!list.hasNextPage}
          loading={list.isFetchingNextPage}
          onMore={() => void list.fetchNextPage()}
          noun="pages"
        />
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete "${deleting?.title ?? ''}"?`}
        description="The page disappears from the shop. Its address becomes free again."
        confirmLabel="Delete page"
        busy={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  )
}

function PageForm({ page }: { page?: PageRow }) {
  const router = useRouter()
  const { can } = usePermissions()
  const { plan } = useEntitlements()
  const writable = can('store:write')
  const translate = plan.has('multi_language.enabled')
  const form = useForm<PageFormValues>({
    resolver: zodResolver(pageSchema),
    ...(page ? { values: pageFormValues(page) } : { defaultValues: emptyPage }),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, setValue, setError } = form
  const { errors, dirtyFields } = formState
  const save = useStaffMutation({
    mutationFn: (v: PageFormValues) => {
      const body = toPageBody(v, { translate, ...(page ? { current: page } : {}) })
      return page
        ? staff.patch<{ data: PageRow }>(`pages/${page.id}`, body)
        : staff.post<{ data: PageRow }>('pages', body)
    },
    success: (d) => (page ? `Page "${d.data.title}" saved.` : `Page "${d.data.title}" created.`),
    invalidate: [['settings', 'pages']],
    onSuccess: () => router.push('/admin/settings/pages'),
    onError: (e) => {
      if (e instanceof HaatbaseError && e.code === 'PAGE_SLUG_TAKEN')
        setError(
          'slug',
          { message: 'Another page already uses this address.' },
          { shouldFocus: true },
        )
    },
  })
  return (
    <form
      noValidate
      aria-label={page ? 'Edit page' : 'New page'}
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-6"
    >
      <fieldset disabled={!writable} className="min-w-0 space-y-5">
        <Field label="Title" required error={errors.title?.message}>
          {(c) => (
            <TextInput
              {...c}
              {...register('title', {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                  // Suggest an address from the title until the person has typed their own.
                  if (!page && !dirtyFields.slug)
                    setValue('slug', slugify(e.target.value), { shouldValidate: false })
                },
              })}
            />
          )}
        </Field>
        <Field
          label="Address"
          required
          hint="Part of the page's web address, like our-story. Lowercase letters, digits and dashes."
          error={errors.slug?.message}
        >
          {(c) => <TextInput {...c} autoComplete="off" spellCheck={false} {...register('slug')} />}
        </Field>
        <Field label="Status" hint="A draft is not shown in the shop.">
          {(c) => (
            <Select {...c} {...register('status')}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </Select>
          )}
        </Field>
        <Field
          label="Page text (HTML)"
          hint="Simple HTML: headings, paragraphs, lists, bold, italic and links. The platform cleans it when you save."
          error={errors.bodyHtml?.message}
        >
          {(c) => (
            <TextArea {...c} rows={12} className="font-mono text-sm" {...register('bodyHtml')} />
          )}
        </Field>
        <Field label="Search title" hint="At most 70 characters." error={errors.seoTitle?.message}>
          {(c) => <TextInput {...c} {...register('seoTitle')} />}
        </Field>
        <Field
          label="Search description"
          hint="At most 320 characters."
          error={errors.seoDescription?.message}
        >
          {(c) => <TextArea {...c} rows={2} {...register('seoDescription')} />}
        </Field>
        <Field
          label="Order"
          hint="Smaller numbers come first. Empty means 0."
          error={errors.sort?.message}
        >
          {(c) => <TextInput {...c} inputMode="numeric" autoComplete="off" {...register('sort')} />}
        </Field>
        {translate ? (
          <fieldset className="min-w-0 space-y-4 rounded-md border-2 border-border p-4">
            <legend className="px-1 font-bold">Bengali</legend>
            <Field label="Title (Bengali)" error={errors.bnTitle?.message}>
              {(c) => <TextInput {...c} lang="bn" {...register('bnTitle')} />}
            </Field>
            <Field label="Page text (Bengali, HTML)" error={errors.bnBody?.message}>
              {(c) => (
                <TextArea
                  {...c}
                  lang="bn"
                  rows={8}
                  className="font-mono text-sm"
                  {...register('bnBody')}
                />
              )}
            </Field>
          </fieldset>
        ) : (
          <Notice>Bengali text is not part of your plan, so only English can be edited.</Notice>
        )}
      </fieldset>
      {!writable ? <Notice>Your role can read pages but not change them.</Notice> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!writable || save.isPending}>
          {save.isPending ? 'Saving…' : page ? 'Save page' : 'Create page'}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/admin/settings/pages">Cancel</Link>
        </Button>
      </div>
    </form>
  )
}

export function PageCreate() {
  const planInfo = usePagesPlan()
  if (planInfo.none) return <Notice>Custom pages are not part of your plan.</Notice>
  return <PageForm />
}

export function PageEditor({ id }: { id: string }) {
  const query = usePage(id)
  return (
    <div>
      <p className="mb-2">
        <Link href="/admin/settings/pages" className="inline-flex min-h-11 items-center">
          ← All pages
        </Link>
      </p>
      {query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Loading text="Loading the page…" />
      ) : (
        <PageForm page={query.data} />
      )}
    </div>
  )
}
