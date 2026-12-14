'use client'

import { Button } from '@/components/ui/button'
import type { Confirmation } from '@/features/admin/billing'
import { Modal } from '../ui'

/**
 * Says what a billing action will do (money, dates, features lost) and sends it only when the
 * confirm button is pressed. Opening, closing or re-rendering it never calls the API.
 */
export function ConfirmationDialog({
  confirmation,
  busy,
  onConfirm,
  onClose,
}: {
  confirmation: Confirmation | null
  busy?: boolean
  onConfirm: (c: Confirmation) => void
  onClose: () => void
}) {
  return (
    <Modal
      open={!!confirmation}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={confirmation?.title ?? ''}
    >
      {confirmation ? (
        <div>
          <ul className="list-disc space-y-2 pl-5">
            {confirmation.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button type="button" variant="ghost" onClick={onClose}>
              Not now
            </Button>
            <Button
              type="button"
              className="h-auto max-w-full whitespace-normal text-left"
              disabled={busy}
              onClick={() => onConfirm(confirmation)}
            >
              {busy ? 'Working…' : confirmation.confirmLabel}
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
