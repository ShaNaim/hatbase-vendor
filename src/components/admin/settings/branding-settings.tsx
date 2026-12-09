/* eslint-disable @next/next/no-img-element -- previews of the store's own small pictures */
'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { BRAND_SLOTS, slotMediaId, slotPatch, type BrandSlot } from '@/features/admin/branding'
import { errorLine } from '@/features/admin/errors'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useMediaItem, useStoreSettings } from '@/features/admin/settings-queries'
import { useToast } from '@/features/admin/toast'
import type { MediaRow, StoreSettings } from '@/features/admin/types'
import { uploadMedia } from '@/features/admin/upload'
import { ConfirmDialog, ErrorPanel, Field, Loading, Notice, TextInput } from '../ui'

export function BrandingView() {
  const query = useStoreSettings()
  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading text="Loading the pictures…" />
  return (
    <div className="space-y-6">
      <p className="text-muted-foreground">
        These pictures are shared by the test and the live shop. The shop shows a change within a
        moment.
      </p>
      <ul className="grid gap-6 lg:grid-cols-2">
        {BRAND_SLOTS.map((slot) => (
          <li key={slot.key}>
            <Slot slot={slot} store={query.data} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function Slot({ slot, store }: { slot: BrandSlot; store: StoreSettings }) {
  const { can } = usePermissions()
  const toast = useToast()
  const writable = can('store:write') && can('media:write')
  const mediaId = slotMediaId(store, slot)
  const media = useMediaItem(mediaId)
  const [alt, setAlt] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const point = useStaffMutation({
    mutationFn: (id: string | null) =>
      staff.patch<{ data: StoreSettings }>('store', slotPatch(slot, id)),
    invalidate: [['settings']],
  })
  const saveAlt = useStaffMutation({
    mutationFn: (text: string) =>
      staff.patch<{ data: MediaRow }>(`media/${mediaId}`, {
        alt: text.trim() === '' ? null : text.trim(),
      }),
    success: `${slot.label} description saved.`,
    invalidate: [['settings', 'media']],
    onSuccess: () => setAlt(null),
  })

  /** Upload, point the slot at it, then remove the old picture so storage does not fill up. */
  async function replace(file: File) {
    setBusy(true)
    try {
      const fresh = await uploadMedia(
        file as File & Blob,
        { purpose: 'store_asset', alt: alt?.trim() || media.data?.alt || '' },
        { api: staff },
      )
      await point.mutateAsync(fresh.id)
      toast.success(`${slot.label} updated.`)
      if (mediaId) await staff.delete(`media/${mediaId}`).catch(() => undefined)
    } catch (error) {
      toast.error(errorLine(error))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await point.mutateAsync(null)
      toast.success(`${slot.label} removed.`)
      if (mediaId) await staff.delete(`media/${mediaId}`).catch(() => undefined)
    } catch {
      /* the mutation has shown the reason */
    } finally {
      setBusy(false)
      setConfirm(false)
    }
  }

  const altValue = alt ?? media.data?.alt ?? ''
  return (
    <section aria-labelledby={`slot-${slot.key}`} className="rounded-md border-2 border-border p-4">
      <h2 id={`slot-${slot.key}`} className="text-lg font-bold">
        {slot.label}
      </h2>
      <p className="text-sm text-muted-foreground">{slot.hint}</p>
      <div className="mt-3 flex min-h-32 items-center justify-center rounded-md bg-surface p-2">
        {!mediaId ? (
          <span className="text-muted-foreground">No picture yet.</span>
        ) : media.isPending ? (
          <Loading />
        ) : media.data?.url ? (
          <img
            src={media.data.url}
            alt={media.data.alt ?? ''}
            className="max-h-48 max-w-full object-contain"
          />
        ) : (
          <span className="text-muted-foreground">The picture is not ready yet.</span>
        )}
      </div>
      {mediaId ? (
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            saveAlt.mutate(altValue)
          }}
        >
          <Field
            label="Description of the picture"
            className="min-w-0 flex-1"
            hint="Read out to people who cannot see it."
          >
            {(c) => (
              <TextInput
                {...c}
                value={altValue}
                disabled={!writable}
                maxLength={300}
                onChange={(e) => setAlt(e.target.value)}
              />
            )}
          </Field>
          <Button
            type="submit"
            variant="outline"
            disabled={!writable || saveAlt.isPending || alt === null}
          >
            Save description
          </Button>
        </form>
      ) : null}
      {writable ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            ref={input}
            id={`file-${slot.key}`}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
            className="sr-only"
            aria-label={`Choose a ${slot.label.toLowerCase()} file`}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void replace(f)
            }}
          />
          <Button type="button" disabled={busy} onClick={() => input.current?.click()}>
            {busy
              ? 'Working…'
              : mediaId
                ? `Replace ${slot.label.toLowerCase()}`
                : `Add ${slot.label.toLowerCase()}`}
          </Button>
          {mediaId ? (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>
              Remove {slot.label.toLowerCase()}
            </Button>
          ) : null}
        </div>
      ) : (
        <Notice className="mt-3">Your role cannot change the pictures.</Notice>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Remove the ${slot.label.toLowerCase()}?`}
        description="The shop stops showing it and the file is deleted."
        confirmLabel={`Remove ${slot.label.toLowerCase()}`}
        busy={busy}
        onConfirm={() => void remove()}
      />
    </section>
  )
}
