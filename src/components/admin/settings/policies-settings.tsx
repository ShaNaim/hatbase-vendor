'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useEntitlements, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useStoreSettings } from '@/features/admin/settings-queries'
import {
  bnField,
  POLICY_KINDS,
  policiesFormValues,
  policiesSchema,
  toPoliciesPatch,
  type PoliciesFormValues,
} from '@/features/admin/settings-policies'
import type { StoreSettings } from '@/features/admin/types'
import { ErrorPanel, Field, Loading, Notice, TextArea } from '../ui'

export function PoliciesView() {
  const query = useStoreSettings()
  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading text="Loading the policies…" />
  return <PoliciesForm store={query.data} />
}

function PoliciesForm({ store }: { store: StoreSettings }) {
  const { can } = usePermissions()
  const { plan } = useEntitlements()
  const writable = can('store:write')
  const translate = plan.has('multi_language.enabled') && store.supportedLocales.includes('bn')
  const form = useForm<PoliciesFormValues>({
    resolver: zodResolver(policiesSchema),
    values: policiesFormValues(store),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState } = form
  const { errors } = formState
  const save = useStaffMutation({
    mutationFn: (v: PoliciesFormValues) =>
      staff.patch<{ data: StoreSettings }>('store', toPoliciesPatch(v, store, { translate })),
    success: 'Policies saved.',
    invalidate: [['settings', 'store']],
  })
  return (
    <form
      noValidate
      aria-label="Policies"
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-6"
    >
      <Notice>
        Write each policy as simple HTML: headings (h2, h3), paragraphs (p), lists (ul, ol, li),
        bold, italic and links. The platform cleans it when you save, and the shop cleans it again
        before showing it. An empty box means the shop shows no such policy.
      </Notice>
      <fieldset disabled={!writable} className="min-w-0 space-y-6">
        {POLICY_KINDS.map((k) => (
          <fieldset key={k.key} className="min-w-0 space-y-4 rounded-md border-2 border-border p-4">
            <legend className="px-1 text-lg font-bold">{k.label}</legend>
            <Field label={`${k.label} (English)`} error={errors[k.key]?.message}>
              {(c) => (
                <TextArea
                  {...c}
                  rows={8}
                  spellCheck
                  className="font-mono text-sm"
                  {...register(k.key)}
                />
              )}
            </Field>
            {translate ? (
              <Field label={`${k.label} (Bengali)`} error={errors[bnField(k.key)]?.message}>
                {(c) => (
                  <TextArea
                    {...c}
                    lang="bn"
                    rows={6}
                    className="font-mono text-sm"
                    {...register(bnField(k.key))}
                  />
                )}
              </Field>
            ) : null}
          </fieldset>
        ))}
      </fieldset>
      {!translate ? (
        <Notice>Bengali text is not part of your plan, so only English can be edited.</Notice>
      ) : null}
      {!writable ? <Notice>Your role can read the policies but not change them.</Notice> : null}
      <Button type="submit" disabled={!writable || save.isPending}>
        {save.isPending ? 'Saving…' : 'Save policies'}
      </Button>
    </form>
  )
}
