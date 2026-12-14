/**
 * `pnpm lighthouse`: runs Lighthouse (its default mobile emulation) against a production server
 * that is already running (`pnpm build && pnpm exec next start --port 3102`). See --help.
 *
 * It uses the Chromium that Playwright installed, writes an HTML and a JSON report per page to
 * `lighthouse-reports/`, prints the four category scores, and exits 1 when one is under its minimum.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { launch } from 'chrome-launcher'
import lighthouse from 'lighthouse'
import { chromium } from '@playwright/test'
import {
  CATEGORIES,
  DEFAULT_THRESHOLDS,
  findFailures,
  firstProductSlug,
  formatTable,
  reportName,
  resolveThresholds,
  scoresFromCategories,
  type PageResult,
} from './lib/lighthouse-report'

const DEFAULT_URL = 'http://localhost:3102'
const OUT_DIR = 'lighthouse-reports'
/** The cart is private: the site tells search engines not to index it, which "SEO" reports as a failure. */
const NOINDEX_ON_PURPOSE = new Set(['/en/cart'])

const HELP = `Usage: pnpm lighthouse [options]

Runs Lighthouse (mobile) on /en, /bn, /en/shop, one product page and /en/cart of a RUNNING
production server, using Playwright's Chromium. Start one first:

  NEXT_PUBLIC_SITE_URL=${DEFAULT_URL} pnpm build && pnpm exec next start --port 3102

Options:
  --url <base>               Base URL (or LIGHTHOUSE_URL). Default: ${DEFAULT_URL}
  --min-performance <n>      Minimum score, 0 to 1 or 0 to 100. Default: ${DEFAULT_THRESHOLDS.performance}
  --min-accessibility <n>    Default: ${DEFAULT_THRESHOLDS.accessibility}
  --min-best-practices <n>   Default: ${DEFAULT_THRESHOLDS['best-practices']}
  --min-seo <n>              Default: ${DEFAULT_THRESHOLDS.seo}
  -h, --help                 Show this help.

The minimums can also come from LIGHTHOUSE_MIN_PERFORMANCE, LIGHTHOUSE_MIN_ACCESSIBILITY,
LIGHTHOUSE_MIN_BEST_PRACTICES and LIGHTHOUSE_MIN_SEO. Reports go to ${OUT_DIR}/ (git-ignored).
Exit code: 0 when every score is at or above its minimum, 1 when not, 2 on a setup error.
`

async function main() {
  const { values } = parseArgs({
    options: {
      url: { type: 'string' },
      'min-performance': { type: 'string' },
      'min-accessibility': { type: 'string' },
      'min-best-practices': { type: 'string' },
      'min-seo': { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
  })
  if (values.help) {
    console.log(HELP)
    return 0
  }
  const base = (values.url ?? process.env.LIGHTHOUSE_URL ?? DEFAULT_URL).replace(/\/+$/, '')
  const thresholds = resolveThresholds(
    {
      performance: values['min-performance'],
      accessibility: values['min-accessibility'],
      'best-practices': values['min-best-practices'],
      seo: values['min-seo'],
    },
    process.env,
  )

  let shop: Response
  try {
    shop = await fetch(`${base}/en/shop`)
  } catch {
    console.error(`No server at ${base}. Start one first (pnpm lighthouse --help).`)
    return 2
  }
  const slug = firstProductSlug(await shop.text())
  if (!slug) {
    console.error(`${base}/en/shop links to no product. Is the catalog seeded (pnpm seed:catalog)?`)
    return 2
  }
  const pages = ['/en', '/bn', '/en/shop', `/en/product/${slug}`, '/en/cart']

  await mkdir(OUT_DIR, { recursive: true })
  const chrome = await launch({
    chromePath: chromium.executablePath(),
    chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu'],
  })
  const results: PageResult[] = []
  try {
    for (const page of pages) {
      console.log(`Auditing ${base}${page} ...`)
      const run = await lighthouse(`${base}${page}`, {
        port: chrome.port,
        output: ['html', 'json'],
        logLevel: 'error',
        onlyCategories: [...CATEGORIES],
      })
      if (!run) throw new Error(`Lighthouse gave no result for ${page}`)
      const [html, json] = run.report as string[]
      const name = path.join(OUT_DIR, reportName(page))
      await writeFile(`${name}.html`, html ?? '')
      await writeFile(`${name}.json`, json ?? '')
      results.push({
        path: page,
        scores: scoresFromCategories(run.lhr.categories),
        ...(NOINDEX_ON_PURPOSE.has(page)
          ? { exempt: { seo: 'the page is noindex on purpose (a cart belongs to one shopper)' } }
          : {}),
      })
    }
  } finally {
    await chrome.kill()
  }

  console.log(`\n${formatTable(results, thresholds)}\n\nReports: ${OUT_DIR}/`)
  const failures = findFailures(results, thresholds)
  if (failures.length > 0) {
    console.error(`${failures.length} score(s) under the minimum.`)
    return 1
  }
  return 0
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(2)
  },
)
