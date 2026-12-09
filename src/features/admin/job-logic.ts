import type { DataJob } from './types'

export type JobStatus = DataJob['status']

export const TERMINAL: readonly JobStatus[] = ['completed', 'completed_with_errors', 'failed']

export const isTerminal = (status: JobStatus) => TERMINAL.includes(status)

/** How often to ask again: quickly at first, then calmer. Returns false once the job is over. */
export function pollInterval(status: JobStatus | undefined, polls: number): number | false {
  if (status && isTerminal(status)) return false
  return polls < 10 ? 1500 : 4000
}

export function statusLabel(job: Pick<DataJob, 'kind' | 'status' | 'options'>): string {
  const dry = job.kind === 'import' && job.options?.dryRun ? ' (trial run, nothing saved)' : ''
  switch (job.status) {
    case 'pending':
      return 'Waiting to start…'
    case 'running':
      return `${job.kind === 'import' ? 'Importing' : 'Exporting'}…${dry}`
    case 'completed':
      return `${job.kind === 'import' ? 'Import finished' : 'Export ready'}${dry}.`
    case 'completed_with_errors':
      return `Import finished, but some rows had problems${dry}.`
    case 'failed':
      return `${job.kind === 'import' ? 'Import' : 'Export'} failed.`
  }
}

export function statsLine(stats: DataJob['stats']): string {
  const parts = [`${stats.rows} rows`]
  if (stats.productsCreated) parts.push(`${stats.productsCreated} products created`)
  if (stats.productsUpdated) parts.push(`${stats.productsUpdated} updated`)
  if (stats.variantsCreated) parts.push(`${stats.variantsCreated} variants created`)
  if (stats.variantsUpdated) parts.push(`${stats.variantsUpdated} variants updated`)
  if (stats.errors) parts.push(`${stats.errors} with errors`)
  return parts.join(', ')
}
