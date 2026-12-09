import type { Sales, UsageRow } from './types'

type Point = Sales['series'][number]

/** The newest day in a zero-filled series: today, in Dhaka time (the API fills days up to now). */
export function todayPoint(series: readonly Point[]): Point | undefined {
  return series.at(-1)
}

/** "+12.5%", "-3%", "0%"; "new" when there was nothing before; "" when the API gave no number. */
export function formatChange(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return ''
  const rounded = Math.round(pct * 10) / 10
  if (rounded === 0) return '0%'
  return `${rounded > 0 ? '+' : '-'}${Math.abs(rounded)}%`
}

export function changeTone(pct: number | null | undefined): 'up' | 'down' | 'flat' {
  if (!pct || !Number.isFinite(pct)) return 'flat'
  return pct > 0 ? 'up' : 'down'
}

export type Bar = {
  x: number
  y: number
  width: number
  height: number
  value: number
  index: number
}

/**
 * Bar geometry for the sales chart, in a `width` x `height` box, bars standing on the baseline.
 * A zero day gets no bar (its height would be zero); the tallest day fills the height.
 */
export function barGeometry(values: readonly number[], width: number, height: number): Bar[] {
  const n = values.length
  if (n === 0) return []
  const max = Math.max(...values, 0)
  const slot = width / n
  const barWidth = Math.max(2, Math.min(28, slot * 0.7))
  return values.map((value, index) => {
    const h = max > 0 ? Math.round((value / max) * height) : 0
    return {
      x: Math.round(index * slot + (slot - barWidth) / 2),
      y: height - h,
      width: Math.round(barWidth),
      height: h,
      value,
      index,
    }
  })
}

/** The limits worth a meter on the dashboard, in order. Unknown or uncounted ones are left out. */
const METERED = ['products.max', 'categories.max', 'storage.gb', 'orders.per_month.max'] as const

export function usageHighlights(rows: readonly UsageRow[]): (UsageRow & { ratio: number })[] {
  const out: (UsageRow & { ratio: number })[] = []
  for (const key of METERED) {
    const row = rows.find((r) => r.key === key)
    if (!row || !row.tracked || row.used === null || !row.limit) continue
    out.push({ ...row, ratio: Math.min(1, row.used / row.limit) })
  }
  return out
}
