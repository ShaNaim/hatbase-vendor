import { describe, expect, it } from 'vitest'
import { barGeometry, changeTone, formatChange, todayPoint, usageHighlights } from './dashboard'
import type { UsageRow } from './types'

describe('dashboard helpers', () => {
  it('formats the change', () => {
    expect(formatChange(12.54)).toBe('+12.5%')
    expect(formatChange(-3)).toBe('-3%')
    expect(formatChange(0)).toBe('0%')
    expect(formatChange(null)).toBe('')
    expect(changeTone(5)).toBe('up')
    expect(changeTone(-1)).toBe('down')
    expect(changeTone(null)).toBe('flat')
  })

  it('takes the last day as today', () => {
    expect(todayPoint([])).toBeUndefined()
    expect(todayPoint([{ start: 'a' }, { start: 'b' }] as never)?.start).toBe('b')
  })

  it('stands bars on the baseline, tallest at full height', () => {
    const bars = barGeometry([0, 50, 100], 300, 100)
    expect(bars.map((b) => b.height)).toEqual([0, 50, 100])
    for (const b of bars) expect(b.y + b.height).toBe(100)
    expect(barGeometry([0, 0], 100, 50).every((b) => b.height === 0)).toBe(true)
    expect(barGeometry([], 100, 50)).toEqual([])
  })

  it('keeps counted limits only', () => {
    const rows = [
      { key: 'products.max', tracked: true, used: 25, limit: 100 },
      { key: 'categories.max', tracked: false, used: null, limit: 10 },
      { key: 'storage.gb', tracked: true, used: 30, limit: 20 },
      { key: 'webhooks.max', tracked: true, used: 1, limit: 2 },
    ] as UsageRow[]
    const out = usageHighlights(rows)
    expect(out.map((r) => r.key)).toEqual(['products.max', 'storage.gb'])
    expect(out[0]!.ratio).toBe(0.25)
    expect(out[1]!.ratio).toBe(1)
  })
})
