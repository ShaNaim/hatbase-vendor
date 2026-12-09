'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { errorLine } from '@/features/admin/errors'
import { useEntitlements, useKey, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { isTerminal, pollInterval, statsLine, statusLabel } from '@/features/admin/job-logic'
import type { DataJob } from '@/features/admin/types'
import { UploadError, uploadMedia } from '@/features/admin/upload'
import { useToast } from '@/features/admin/toast'
import { CheckRow, ErrorPanel, Field, Loading, Notice, PageHeader, Select } from '../ui'

/** Follows one job until it ends, asking more slowly the longer it takes. */
function JobStatus({ jobId, title }: { jobId: string; title: string }) {
  const key = useKey()
  const polls = useRef(0)
  const job = useQuery({
    queryKey: key('data-jobs', jobId),
    queryFn: async () => {
      polls.current++
      return (await staff.get<{ data: DataJob }>(`data-jobs/${jobId}`)).data
    },
    refetchInterval: (q) => pollInterval(q.state.data?.status, polls.current),
    staleTime: 0,
  })
  if (job.isError) return <ErrorPanel error={job.error} onRetry={() => void job.refetch()} />
  if (job.isPending) return <Loading text="Starting…" />
  const j = job.data
  const done = isTerminal(j.status)
  return (
    <section
      aria-label={title}
      className="space-y-3 rounded-md border-2 border-border p-4"
      data-testid="job-status"
    >
      <h3 className="text-lg font-bold">{title}</h3>
      <p role="status" aria-live="polite" className="font-semibold">
        {statusLabel(j)}
      </p>
      {done || j.stats.rows > 0 ? <p>{statsLine(j.stats)}</p> : null}
      {j.error ? (
        <p role="alert" className="font-semibold text-destructive">
          {j.error}
        </p>
      ) : null}
      {j.kind === 'export' && j.status === 'completed' ? (
        j.downloadUrl ? (
          <p>
            <Button asChild>
              <a href={j.downloadUrl} download>
                Download the CSV
              </a>
            </Button>
            <span className="ml-3 text-sm text-muted-foreground">
              The link works for 5 minutes.
            </span>
          </p>
        ) : (
          <Button type="button" variant="outline" onClick={() => void job.refetch()}>
            Get a new download link
          </Button>
        )
      ) : null}
      {j.errors && j.errors.length > 0 ? (
        <div>
          <p className="font-semibold">
            Problems{' '}
            {j.errors.length < j.stats.errors
              ? `(first ${j.errors.length} of ${j.stats.errors})`
              : `(${j.errors.length})`}
          </p>
          <div
            className="max-h-80 overflow-auto rounded-md border-2 border-border"
            tabIndex={0}
            role="region"
            aria-label="Rows with problems"
          >
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr>
                  <th scope="col" className="p-2">
                    Row
                  </th>
                  <th scope="col" className="p-2">
                    Product
                  </th>
                  <th scope="col" className="p-2">
                    Column
                  </th>
                  <th scope="col" className="p-2">
                    Problem
                  </th>
                </tr>
              </thead>
              <tbody>
                {j.errors.map((e, i) => (
                  <tr key={i} className="border-t border-border align-top">
                    <td className="p-2">{e.row}</td>
                    <td className="p-2">{e.handle}</td>
                    <td className="p-2">{e.field ?? ''}</td>
                    <td className="p-2">{e.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function ExportBox({ onStart }: { onStart: (id: string) => void }) {
  const [status, setStatus] = useState('')
  const start = useStaffMutation({
    mutationFn: async () =>
      (await staff.post<{ data: DataJob }>('products/export', status ? { status } : {})).data,
    success: 'Export started.',
    onSuccess: (j) => onStart(j.id),
  })
  return (
    <section aria-labelledby="export-h" className="space-y-3 rounded-md border-2 border-border p-4">
      <h2 id="export-h" className="text-xl font-bold">
        Export products
      </h2>
      <p className="text-muted-foreground">
        One row per variant, in the same format the import reads.
      </p>
      <Field label="Which products">
        {(c) => (
          <Select {...c} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All products</option>
            <option value="active">Active only</option>
            <option value="draft">Drafts only</option>
            <option value="archived">Archived only</option>
          </Select>
        )}
      </Field>
      <Button type="button" disabled={start.isPending} onClick={() => start.mutate(undefined)}>
        {start.isPending ? 'Starting…' : 'Export to CSV'}
      </Button>
    </section>
  )
}

function ImportBox({ onStart }: { onStart: (id: string) => void }) {
  const toast = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [mode, setMode] = useState<'create_only' | 'upsert'>('create_only')
  const [dryRun, setDryRun] = useState(true)
  const [stage, setStage] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!file) return setProblem('Choose a CSV file first.')
    setBusy(true)
    setProblem('')
    try {
      const media = await uploadMedia(
        file,
        { purpose: 'import' },
        { api: staff, onStage: (s) => setStage(`${s}…`) },
      )
      setStage('starting the import…')
      const job = (
        await staff.post<{ data: DataJob }>('products/import', { mediaId: media.id, mode, dryRun })
      ).data
      toast.success(dryRun ? 'Trial run started: nothing will be saved.' : 'Import started.')
      onStart(job.id)
      setFile(null)
      if (input.current) input.current.value = ''
    } catch (error) {
      const text = error instanceof UploadError ? error.message : errorLine(error)
      setProblem(text)
      toast.error(text)
    }
    setStage('')
    setBusy(false)
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="import-h"
      className="space-y-3 rounded-md border-2 border-border p-4"
    >
      <h2 id="import-h" className="text-xl font-bold">
        Import products
      </h2>
      <p className="text-muted-foreground">
        A CSV with one row per variant. Export first to get a file in the right shape. Each product
        is saved on its own, so a bad row only reports its own problem.
      </p>
      <Field label="CSV file" error={problem || undefined} hint="Up to 20 MB, 10,000 rows.">
        {(c) => (
          <input
            {...c}
            ref={input}
            type="file"
            accept=".csv,text/csv"
            className="block min-h-11 w-full rounded-md border-2 border-border bg-background p-2 aria-[invalid=true]:border-destructive"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        )}
      </Field>
      <Field label="When a product already exists">
        {(c) => (
          <Select {...c} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="create_only">Report it as a problem (add new products only)</option>
            <option value="upsert">Update it</option>
          </Select>
        )}
      </Field>
      <CheckRow
        label="Trial run first"
        hint="Checks every row and reports problems without saving anything."
        checked={dryRun}
        onChange={(e) => setDryRun(e.target.checked)}
      />
      <Button type="submit" disabled={busy}>
        {busy ? 'Working…' : dryRun ? 'Check the file' : 'Import products'}
      </Button>
      <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
        {stage}
      </p>
    </form>
  )
}

export function CsvPanel() {
  const { can } = usePermissions()
  const { plan } = useEntitlements()
  const [jobs, setJobs] = useState<{ id: string; title: string }[]>([])
  const add = (title: string) => (id: string) => setJobs((all) => [{ id, title }, ...all])
  const canImport = plan.has('bulk_import.enabled')
  const canExport = plan.has('data_export.enabled')
  return (
    <div>
      <p>
        <Link href="/admin/products">← All products</Link>
      </p>
      <div className="mt-3">
        <PageHeader title="Import and export" />
      </div>
      {!can('products:write') ? (
        <Notice className="mb-4">Your role cannot import or export products.</Notice>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-2">
        {canExport ? (
          <ExportBox onStart={add('Export')} />
        ) : (
          <Notice>CSV export is not part of your plan.</Notice>
        )}
        {canImport ? (
          <ImportBox onStart={add('Import')} />
        ) : (
          <Notice>CSV import is not part of your plan. A bigger plan includes it.</Notice>
        )}
      </div>
      <div className="mt-6 space-y-4" aria-live="polite">
        {jobs.map((j) => (
          <JobStatus key={j.id} jobId={j.id} title={`${j.title} job`} />
        ))}
      </div>
    </div>
  )
}
