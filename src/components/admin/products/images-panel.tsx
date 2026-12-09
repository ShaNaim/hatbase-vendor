/* eslint-disable @next/next/no-img-element -- the API serves sized renditions; thumbnails are small */
'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Trash2, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { errorLine } from '@/features/admin/errors'
import { useAdminEnv, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useToast } from '@/features/admin/toast'
import { imagesOf, mediaPayload, moveItem, type ImageItem } from '@/features/admin/product-logic'
import type { ProductDetail } from '@/features/admin/types'
import { UploadError, uploadMedia } from '@/features/admin/upload'
import { ConfirmDialog, Field, Notice, TextInput } from '../ui'

type Shown = ImageItem & { url: string | null }

function toShown(product: ProductDetail): Shown[] {
  const byId = new Map(product.media.map((m) => [m.mediaId, m]))
  return imagesOf(product).map((it) => {
    const m = byId.get(it.mediaId)
    const small = m?.image?.renditions
      ? Object.values(m.image.renditions).sort((a, b) => a.width - b.width)[0]
      : undefined
    return { ...it, url: small?.url ?? m?.image?.url ?? null }
  })
}

/**
 * Pictures of a product: upload (several at once), alt text, order and removal. Uploads and
 * removals are saved at once; alt text and order are saved with "Save pictures", so a slip of
 * a button never rewrites the order. The first picture is the one shown in lists.
 */
export function ImagesPanel({ product }: { product: ProductDetail }) {
  const { can } = usePermissions()
  const toast = useToast()
  const queryClient = useQueryClient()
  const env = useAdminEnv()
  const server = useMemo(() => toShown(product), [product])
  const [items, setItems] = useState<Shown[]>(server)
  // When the product comes back from the API, show what it now holds (adjusting state while rendering).
  const [seen, setSeen] = useState(server)
  if (seen !== server) {
    setSeen(server)
    setItems(server)
  }
  const [status, setStatus] = useState<string>('')
  const [failures, setFailures] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [removing, setRemoving] = useState<Shown | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const editable = can('products:write') && can('media:write')

  const putMedia = async (list: readonly ImageItem[]) => {
    const p = (
      await staff.put<{ data: ProductDetail }>(`products/${product.id}/media`, mediaPayload(list))
    ).data
    queryClient.setQueryData(['admin', env, 'products', 'detail', product.id], p)
    void queryClient.invalidateQueries({ queryKey: ['admin', env, 'products', 'list'] })
    return p
  }

  const save = useStaffMutation({
    mutationFn: () => putMedia(items),
    success: 'Pictures saved.',
  })
  const remove = useStaffMutation({
    mutationFn: async (item: Shown) => {
      const p = await putMedia(items.filter((i) => i.mediaId !== item.mediaId))
      // Free the stored file too. If something else still uses it the API says so; the picture is off the product anyway.
      await staff.delete(`media/${item.mediaId}`).catch(() => undefined)
      return p
    },
    success: 'Picture removed.',
    onSuccess: () => setRemoving(null),
    onError: () => setRemoving(null),
  })

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setUploading(true)
    setFailures([])
    const added: ImageItem[] = []
    const problems: string[] = []
    let n = 0
    for (const file of Array.from(files)) {
      n++
      try {
        const media = await uploadMedia(
          file,
          { purpose: 'product', alt: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') },
          {
            api: staff,
            onStage: (s) =>
              setStatus(
                `${file.name} (${n} of ${files.length}): ${s === 'preparing' ? 'preparing' : s === 'sending' ? 'sending' : s === 'finishing' ? 'finishing' : 'processing'}…`,
              ),
          },
        )
        added.push({ mediaId: media.id, variantId: null, alt: media.alt ?? '' })
      } catch (error) {
        problems.push(
          `${file.name}: ${error instanceof UploadError ? error.message : errorLine(error)}`,
        )
      }
    }
    if (added.length > 0) {
      try {
        await putMedia([...items, ...added])
        toast.success(`${added.length} picture${added.length === 1 ? '' : 's'} added.`)
      } catch (error) {
        problems.push(errorLine(error))
      }
    }
    setFailures(problems)
    if (problems.length > 0)
      toast.error(
        problems.length === 1
          ? (problems[0] as string)
          : `${problems.length} pictures could not be added.`,
      )
    setStatus('')
    setUploading(false)
    if (input.current) input.current.value = ''
  }

  const dirty =
    JSON.stringify(items.map((i) => [i.mediaId, i.alt])) !==
    JSON.stringify(server.map((i) => [i.mediaId, i.alt]))

  return (
    <section aria-labelledby="images-h" className="space-y-4 rounded-md border-2 border-border p-4">
      <h2 id="images-h" className="text-xl font-bold">
        Pictures
      </h2>
      {editable ? (
        <div>
          <label
            htmlFor="image-files"
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-2 border-accent px-5 font-semibold text-accent hover:bg-accent hover:text-accent-foreground has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2"
          >
            <Upload aria-hidden className="size-5" />
            {uploading ? 'Uploading…' : 'Add pictures'}
            <input
              ref={input}
              id="image-files"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
              multiple
              disabled={uploading}
              className="sr-only"
              onChange={(e) => void onFiles(e.target.files)}
            />
          </label>
          <p className="mt-1 text-sm text-muted-foreground">
            JPEG, PNG, WebP, AVIF or GIF, up to 10 MB each.
          </p>
        </div>
      ) : (
        <Notice>Your role cannot change pictures.</Notice>
      )}
      <p role="status" aria-live="polite" className="min-h-6 text-sm text-muted-foreground">
        {status}
      </p>
      {failures.length > 0 ? (
        <ul role="alert" className="list-disc space-y-1 pl-6 font-semibold text-destructive">
          {failures.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      ) : null}
      {items.length === 0 ? (
        <p className="text-muted-foreground">
          No pictures yet. A product sells better with at least one.
        </p>
      ) : (
        <ol className="space-y-3">
          {items.map((it, i) => (
            <li
              key={it.mediaId}
              data-testid="product-image"
              className="grid gap-3 rounded-md border-2 border-border p-3 sm:grid-cols-[6rem_1fr_auto]"
            >
              <div className="size-24 overflow-hidden rounded-md bg-surface">
                {it.url ? <img src={it.url} alt="" className="size-full object-cover" /> : null}
              </div>
              <Field
                label={`Alt text, picture ${i + 1}${i === 0 ? ' (main)' : ''}`}
                hint="Describes the picture for people who cannot see it."
              >
                {(c) => (
                  <TextInput
                    {...c}
                    value={it.alt}
                    disabled={!editable}
                    onChange={(e) =>
                      setItems((all) =>
                        all.map((x) =>
                          x.mediaId === it.mediaId ? { ...x, alt: e.target.value } : x,
                        ),
                      )
                    }
                  />
                )}
              </Field>
              {editable ? (
                <div className="flex flex-wrap items-end gap-1 sm:flex-col sm:items-stretch">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={i === 0}
                    aria-label={`Move picture ${i + 1} up`}
                    onClick={() => setItems((all) => moveItem(all, i, i - 1))}
                  >
                    <ArrowUp aria-hidden /> Up
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={i === items.length - 1}
                    aria-label={`Move picture ${i + 1} down`}
                    onClick={() => setItems((all) => moveItem(all, i, i + 1))}
                  >
                    <ArrowDown aria-hidden /> Down
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Remove picture ${i + 1}`}
                    onClick={() => setRemoving(it)}
                  >
                    <Trash2 aria-hidden /> Remove
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}
      {editable && items.length > 0 ? (
        <Button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? 'Saving…' : dirty ? 'Save pictures' : 'Pictures saved'}
        </Button>
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this picture?"
        description="It is taken off the product and its file is deleted."
        confirmLabel="Remove picture"
        busy={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </section>
  )
}
