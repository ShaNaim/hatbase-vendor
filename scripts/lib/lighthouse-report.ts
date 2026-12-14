/** Pure helpers for `pnpm lighthouse`: thresholds, the score table and the pass/fail check. */

export const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'] as const
export type Category = (typeof CATEGORIES)[number]
export type Scores = Record<Category, number | null>
export type Thresholds = Record<Category, number>

export const DEFAULT_THRESHOLDS: Thresholds = {
  performance: 0.8,
  accessibility: 0.95,
  'best-practices': 0.95,
  seo: 0.95,
}

export type PageResult = {
  path: string
  scores: Scores
  /** Categories whose minimum does not apply, with the reason (a noindex page fails "SEO" on purpose). */
  exempt?: Partial<Record<Category, string>>
}

/** Defaults, then env (LIGHTHOUSE_MIN_PERFORMANCE ...), then flag overrides. Values are 0 to 1, or 0 to 100. */
export function resolveThresholds(
  overrides: Partial<Record<Category, string | undefined>> = {},
  env: Record<string, string | undefined> = {},
): Thresholds {
  const out = { ...DEFAULT_THRESHOLDS }
  for (const c of CATEGORIES) {
    const raw = overrides[c] ?? env[`LIGHTHOUSE_MIN_${c.replace('-', '_').toUpperCase()}`]
    if (raw === undefined || raw.trim() === '') continue
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      throw new Error(
        `The ${c} threshold must be a number from 0 to 100 (or 0 to 1), got "${raw}".`,
      )
    }
    out[c] = n > 1 ? n / 100 : n
  }
  return out
}

/** Reads the four category scores from a Lighthouse result (`lhr.categories`). */
export function scoresFromCategories(
  categories: Record<string, { score: number | null } | undefined>,
): Scores {
  const scores = {} as Scores
  for (const c of CATEGORIES) scores[c] = categories[c]?.score ?? null
  return scores
}

const asPoints = (s: number | null) => (s === null ? null : Math.round(s * 100))

/** Every score under its threshold (a missing score counts as a failure). */
export function findFailures(
  results: PageResult[],
  thresholds: Thresholds,
): { path: string; category: Category; score: number | null; min: number }[] {
  const failures: { path: string; category: Category; score: number | null; min: number }[] = []
  for (const { path, scores, exempt } of results) {
    for (const c of CATEGORIES) {
      if (exempt?.[c]) continue
      const score = scores[c]
      if (score === null || Math.round(score * 100) < Math.round(thresholds[c] * 100)) {
        failures.push({ path, category: c, score, min: thresholds[c] })
      }
    }
  }
  return failures
}

/** A plain-text table: one row per page, scores out of 100, a "!" after a score under its threshold. */
export function formatTable(results: PageResult[], thresholds: Thresholds): string {
  const header = ['Page', 'Performance', 'Accessibility', 'Best practices', 'SEO']
  const rows = results.map(({ path, scores, exempt }) => [
    path,
    ...CATEGORIES.map((c) => {
      const points = asPoints(scores[c])
      if (exempt?.[c]) return `${points ?? 'n/a'} *`
      if (points === null) return 'n/a !'
      return points < Math.round(thresholds[c] * 100) ? `${points} !` : String(points)
    }),
  ])
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)))
  const line = (cells: string[]) =>
    cells
      .map((cell, i) => (i === 0 ? cell.padEnd(widths[i]!) : cell.padStart(widths[i]!)))
      .join('  ')
  return [
    line(header),
    widths.map((w) => '-'.repeat(w)).join('  '),
    ...rows.map(line),
    '',
    `Minimum: ${CATEGORIES.map((c) => `${c} ${Math.round(thresholds[c] * 100)}`).join(', ')}. "!" marks a score under its minimum.`,
    ...results.flatMap(({ path, exempt }) =>
      Object.entries(exempt ?? {}).map(([c, why]) => `* ${path} ${c} is not checked: ${why}`),
    ),
  ].join('\n')
}

/** A file name for a page's report: "/en/shop" becomes "en-shop", "/" becomes "root". */
export function reportName(path: string): string {
  const name = path.replace(/^\/+|\/+$/g, '').replace(/[^A-Za-z0-9]+/g, '-')
  return name || 'root'
}

/** The first product slug in a page of HTML that links to products, or null. */
export function firstProductSlug(html: string): string | null {
  return /href="\/(?:en|bn)\/product\/([a-z0-9-]+)"/.exec(html)?.[1] ?? null
}
