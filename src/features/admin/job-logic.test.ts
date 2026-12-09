import { describe, expect, it } from 'vitest'
import { isTerminal, pollInterval, statsLine, statusLabel } from './job-logic'
import type { DataJob } from './types'

describe('job logic', () => {
  it('stops polling when the job is over', () => {
    for (const s of ['completed', 'completed_with_errors', 'failed'] as const) {
      expect(isTerminal(s)).toBe(true)
      expect(pollInterval(s, 0)).toBe(false)
    }
    expect(isTerminal('running')).toBe(false)
  })
  it('slows down after a while', () => {
    expect(pollInterval('pending', 0)).toBe(1500)
    expect(pollInterval('running', 20)).toBe(4000)
    expect(pollInterval(undefined, 0)).toBe(1500)
  })
  it('says what happened', () => {
    expect(statusLabel({ kind: 'import', status: 'completed_with_errors', options: {} })).toMatch(
      /problems/,
    )
    expect(statusLabel({ kind: 'import', status: 'completed', options: { dryRun: true } })).toMatch(
      /nothing saved/,
    )
    expect(statusLabel({ kind: 'export', status: 'completed', options: {} })).toBe('Export ready.')
    expect(statusLabel({ kind: 'export', status: 'failed', options: {} })).toBe('Export failed.')
  })
  it('lists only the non-zero counts', () => {
    const stats = {
      rows: 4,
      productsCreated: 2,
      productsUpdated: 0,
      variantsCreated: 3,
      variantsUpdated: 0,
      errors: 1,
    } as DataJob['stats']
    expect(statsLine(stats)).toBe('4 rows, 2 products created, 3 variants created, 1 with errors')
  })
})
