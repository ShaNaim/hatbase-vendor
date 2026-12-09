'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useStaffMutation } from '@/features/admin/hooks'
import {
  previewStock,
  REASONS,
  stockSchema,
  toAdjustBody,
  type StockValues,
} from '@/features/admin/stock-form'
import type { StockResult } from '@/features/admin/types'
import { Field, Modal, Select, TextArea, TextInput } from '../ui'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  variant: { id: string; label: string; stock: number }
}

/** Add, remove or set the stock of one variant. The result is shown before it is saved. */
export function StockDialog({ open, onOpenChange, variant }: Props) {
  const form = useForm<StockValues>({
    resolver: zodResolver(stockSchema),
    defaultValues: { mode: 'delta', amount: '', reason: 'adjustment', note: '' },
  })
  const { register, handleSubmit, formState, control, reset } = form
  const { errors } = formState
  useEffect(() => {
    if (open) reset({ mode: 'delta', amount: '', reason: 'adjustment', note: '' })
  }, [open, reset])

  const mode = useWatch({ control, name: 'mode' })
  const amount = useWatch({ control, name: 'amount' })
  const preview = previewStock(variant.stock, { mode, amount })

  const adjust = useStaffMutation({
    mutationFn: async (values: StockValues) =>
      (
        await staff.post<{ data: StockResult }>(
          'inventory/adjust',
          toAdjustBody(variant.id, values),
        )
      ).data,
    success: (r) => `Stock of ${variant.label} is now ${r.stock}.`,
    invalidate: [['products'], ['dashboard']],
    onSuccess: () => onOpenChange(false),
  })

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Adjust stock: ${variant.label}`}
      description={`In stock now: ${variant.stock}.`}
    >
      <form onSubmit={handleSubmit((v) => adjust.mutate(v))} noValidate className="space-y-4">
        <fieldset>
          <legend className="font-semibold">What do you want to do?</legend>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              value="delta"
              className="size-5 accent-[var(--color-accent)]"
              {...register('mode')}
            />
            Add or remove some (use a minus to remove)
          </label>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              value="set"
              className="size-5 accent-[var(--color-accent)]"
              {...register('mode')}
            />
            Set the exact number
          </label>
        </fieldset>
        <Field
          label={mode === 'set' ? 'New stock' : 'Change'}
          error={errors.amount?.message}
          hint={preview !== null ? `Stock will be ${preview}.` : undefined}
        >
          {(c) => (
            <TextInput {...c} inputMode="numeric" autoComplete="off" {...register('amount')} />
          )}
        </Field>
        <Field label="Reason" error={errors.reason?.message}>
          {(c) => (
            <Select {...c} {...register('reason')}>
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Note (optional)" error={errors.note?.message}>
          {(c) => <TextArea {...c} rows={2} {...register('note')} />}
        </Field>
        {preview !== null && preview < 0 ? (
          <p role="alert" className="font-semibold text-destructive">
            That would take stock below zero.
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={adjust.isPending}>
            {adjust.isPending ? 'Saving…' : 'Save stock'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
