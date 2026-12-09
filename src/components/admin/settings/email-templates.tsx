'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { errorLine } from '@/features/admin/errors'
import { useEntitlements, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import {
  groupTemplates,
  LOCALE_NAME,
  templateSchema,
  templateValues,
  variableTag,
  type TemplateGroup,
  type TemplateValues,
} from '@/features/admin/settings-notifications'
import { useEmailTemplates, useNotificationSettings } from '@/features/admin/settings-queries'
import type { EmailTemplate } from '@/features/admin/types'
import {
  Badge,
  ConfirmDialog,
  ErrorPanel,
  Field,
  Loading,
  Modal,
  Notice,
  TextArea,
  TextInput,
} from '../ui'

type Preview = { subject: string; html: string; text: string }

export function EmailTemplates() {
  const { can } = usePermissions()
  const { plan, isError: planFailed } = useEntitlements()
  const allowed = plan.has('email.custom_templates.enabled')
  const query = useEmailTemplates(plan.ready || planFailed)
  const settings = useNotificationSettings()
  const [editing, setEditing] = useState<EmailTemplate | null>(null)
  const writable = can('notifications:write') && allowed
  return (
    <section aria-labelledby="tpl-h" className="space-y-4">
      <h2 id="tpl-h" className="text-xl font-bold">
        Email templates
      </h2>
      {!allowed ? (
        <Notice>
          Changing the wording of emails is not part of your plan. The platform&apos;s standard
          wording is used, and you can still read it here.
        </Notice>
      ) : (
        <p className="text-muted-foreground">
          Change the wording per event and language. Without a change the platform&apos;s standard
          wording is used.
        </p>
      )}
      {query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Loading text="Loading the templates…" />
      ) : (
        <ul className="divide-y divide-border rounded-md border-2 border-border">
          {groupTemplates(query.data, settings.data ?? []).map((g: TemplateGroup) => (
            <li
              key={g.eventKey}
              data-testid="template-row"
              className="flex flex-wrap items-center gap-2 p-3"
            >
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{g.label}</span>
                <span className="block font-mono text-sm text-muted-foreground">{g.eventKey}</span>
              </span>
              {(['en', 'bn'] as const).map((loc) => {
                const t = g[loc]
                if (!t) return null
                return (
                  <span key={loc} className="flex items-center gap-1">
                    {t.overridden ? <Badge tone="good">Changed</Badge> : null}
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`${writable ? 'Edit' : 'View'} ${g.eventKey} (${LOCALE_NAME[loc]})`}
                      onClick={() => setEditing(t)}
                    >
                      {LOCALE_NAME[loc]}
                    </Button>
                  </span>
                )
              })}
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing ? `${editing.eventKey} (${LOCALE_NAME[editing.locale]})` : ''}
      >
        {editing ? (
          <TemplateEditor template={editing} writable={writable} onDone={() => setEditing(null)} />
        ) : null}
      </Modal>
    </section>
  )
}

function TemplateEditor({
  template,
  writable,
  onDone,
}: {
  template: EmailTemplate
  writable: boolean
  onDone: () => void
}) {
  const path = `email/templates/${template.eventKey}/${template.locale}`
  const form = useForm<TemplateValues>({
    resolver: zodResolver(templateSchema),
    defaultValues: templateValues(template),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, getValues } = form
  const { errors } = formState
  const [preview, setPreview] = useState<Preview | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)

  const save = useStaffMutation({
    mutationFn: (v: TemplateValues) =>
      staff.put<{ data: EmailTemplate }>(path, {
        subject: v.subject.trim(),
        html: v.html.trim(),
        text: v.text.trim(),
      }),
    success: 'Template saved.',
    invalidate: [['settings', 'email-templates']],
    onSuccess: onDone,
  })
  const remove = useStaffMutation({
    mutationFn: () => staff.delete(path),
    success: 'Back to the standard wording.',
    invalidate: [['settings', 'email-templates']],
    onSuccess: onDone,
    onError: () => setConfirm(false),
  })
  const show = useStaffMutation({
    mutationFn: (v: TemplateValues) =>
      staff.post<{ data: Preview }>('email/templates/preview', {
        eventKey: template.eventKey,
        locale: template.locale,
        subject: v.subject,
        html: v.html,
        text: v.text,
      }),
    onSuccess: (d) => {
      setPreviewError(null)
      setPreview(d.data)
    },
    onError: (e) => setPreviewError(errorLine(e)),
  })

  return (
    <form
      noValidate
      aria-label="Email template"
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-4"
    >
      <div>
        <p className="font-semibold">Variables you can use</p>
        <ul className="mt-1 flex flex-wrap gap-2" aria-label="Variables">
          {template.variables.map((v) => (
            <li key={v} className="rounded-full bg-surface px-2.5 py-0.5 font-mono text-sm">
              {variableTag(v)}
            </li>
          ))}
        </ul>
        {template.itemVariables.length > 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Inside {'{{#each items}}…{{/each}}'}:{' '}
            {template.itemVariables.map(variableTag).join(' ')}
          </p>
        ) : null}
        <p className="mt-2 text-sm text-muted-foreground">
          Also {'{{#if name}}…{{/if}}'} for optional parts. Raw output ({'{{{x}}}'}) is refused.
        </p>
      </div>
      <fieldset disabled={!writable} className="min-w-0 space-y-4">
        <Field label="Subject" required error={errors.subject?.message}>
          {(c) => <TextInput {...c} lang={template.locale} {...register('subject')} />}
        </Field>
        <Field
          label="Body (HTML)"
          required
          hint="The platform cleans it when you save."
          error={errors.html?.message}
        >
          {(c) => (
            <TextArea
              {...c}
              lang={template.locale}
              rows={10}
              className="font-mono text-sm"
              {...register('html')}
            />
          )}
        </Field>
        <Field label="Plain-text version" required error={errors.text?.message}>
          {(c) => (
            <TextArea
              {...c}
              lang={template.locale}
              rows={6}
              className="font-mono text-sm"
              {...register('text')}
            />
          )}
        </Field>
      </fieldset>
      {!writable ? <Notice>You can read this template but not change it.</Notice> : null}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={show.isPending}
          onClick={() => {
            const v = getValues()
            show.mutate(v)
          }}
        >
          {show.isPending ? 'Rendering…' : 'Preview'}
        </Button>
        {writable ? (
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save template'}
          </Button>
        ) : null}
        {writable && template.overridden ? (
          <Button type="button" variant="ghost" onClick={() => setConfirm(true)}>
            Remove my changes
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={onDone}>
          Close
        </Button>
      </div>
      {previewError ? (
        <p role="alert" className="font-semibold text-destructive">
          {previewError}
        </p>
      ) : null}
      {preview ? (
        <div aria-label="Preview" role="group" className="space-y-2">
          <p>
            <span className="font-semibold">Subject:</span> {preview.subject}
          </p>
          {/* The sample email in a sandbox with no scripts, so nothing in it can run. */}
          <iframe
            title="Email preview"
            sandbox=""
            srcDoc={preview.html}
            className="h-72 w-full rounded-md border-2 border-border bg-white"
          />
        </div>
      ) : null}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Remove your changes?"
        description="This email goes back to the platform's standard wording."
        confirmLabel="Remove changes"
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </form>
  )
}
