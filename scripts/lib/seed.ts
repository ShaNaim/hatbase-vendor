import { HaatbaseError } from '../../src/lib/haatbase/errors'
import { BRAND } from '../catalog/brand'
import { categories } from '../catalog/categories'
import { collections } from '../catalog/collections'
import { productImageFile } from '../catalog/images'
import { products } from '../catalog/products'
import { coupons, pages, policies, shipping, storeInfo } from '../catalog/store'
import type { ProductSeed } from '../catalog/types'
import type { SeedApi, Body, Json, MediaRow } from './seed-api'
import {
  NO_TRANSLATIONS_NOTE,
  Summary,
  buildStorePatch,
  cartesian,
  classifyError,
  describePlanLimit,
  findVariant,
  planProductWork,
  stripTranslations,
  toHtml,
  variantSku,
} from './seed-logic'

export type ImageFile = { file: string; purpose: 'product' | 'store_asset'; alt: string }

export type SeedOptions = {
  /** Overwrite store sections the vendor already filled. */
  force: boolean
  /** Do not upload images (and so no image-dependent parts). */
  skipImages: boolean
  log: (message: string) => void
  sleep: (ms: number) => Promise<void>
  now: () => number
  readImage: (file: string) => Promise<Uint8Array>
  imageFiles: ImageFile[]
  /** How long to wait for the API worker to process uploads. */
  imageTimeoutMs?: number
  pollMs?: number
}

type Ctx = { api: SeedApi; opts: SeedOptions; summary: Summary; translations: boolean }

const BRAND_FILES = {
  logoMediaId: 'brand-logo.webp',
  faviconMediaId: 'brand-favicon.webp',
  bannerMediaId: 'brand-banner.webp',
  ogMediaId: 'brand-og.webp',
} as const

/** Product and brand images the seed wants, in upload order. */
export function catalogImageFiles(): ImageFile[] {
  const files: ImageFile[] = []
  for (const p of products)
    p.images.forEach((_, i) =>
      files.push({ file: productImageFile(p.slug, i + 1), purpose: 'product', alt: p.title.en }),
    )
  for (const f of Object.values(BRAND_FILES))
    files.push({
      file: f,
      purpose: 'store_asset',
      alt: `${BRAND.name} ${f.replace(/^brand-|\.webp$/g, '')}`,
    })
  return files
}

const reason = (e: unknown) => {
  if (!(e instanceof HaatbaseError)) return e instanceof Error ? e.message : String(e)
  const d = Array.isArray(e.details)
    ? ` [${(e.details as { path?: string; message?: string }[]).map((x) => `${x.path}: ${x.message}`).join('; ')}]`
    : ''
  return `${e.status || 'network'} ${e.code}: ${e.message}${d}`
}

/**
 * Runs one create. Plan limits and missing features are reported, not thrown.
 * `translations` in the body are dropped (and remembered) when the plan has no multi-language.
 */
async function attempt<T>(
  ctx: Ctx,
  section: string,
  what: string,
  body: Body | null,
  run: (body: Body | null) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; kind: 'limit' | 'conflict' | 'failed' }> {
  const send = body && !ctx.translations ? (stripTranslations(body) as Body) : body
  try {
    return { ok: true, value: await run(send) }
  } catch (error) {
    const kind = classifyError(error)
    if (kind === 'feature_not_in_plan' && body && 'translations' in body && ctx.translations) {
      ctx.translations = false
      ctx.summary.note(NO_TRANSLATIONS_NOTE)
      return attempt(ctx, section, what, body, run)
    }
    if (kind === 'plan_limit') {
      ctx.summary.limited(section)
      ctx.summary.note(describePlanLimit(what, error as HaatbaseError))
      ctx.opts.log(`  ! ${what}: plan limit reached`)
      return { ok: false, kind: 'limit' }
    }
    if (kind === 'conflict') {
      ctx.summary.skipped(section)
      ctx.opts.log(`  = ${what}: already exists (409)`)
      return { ok: false, kind: 'conflict' }
    }
    ctx.summary.failed(section, what, reason(error))
    ctx.opts.log(`  x ${what}: ${reason(error)}`)
    return { ok: false, kind: 'failed' }
  }
}

// ------------------------------------------------------------------ images

async function syncImages(ctx: Ctx): Promise<Map<string, string>> {
  const { api, opts, summary } = ctx
  const ready = new Map<string, string>()
  if (opts.skipImages) {
    summary.note('Images were skipped (--no-images).')
    return ready
  }
  opts.log('Images')
  const existing = new Map<string, MediaRow>()
  for (const purpose of ['product', 'store_asset'] as const)
    for (const m of await api.listMedia(purpose)) {
      const key = `${purpose}:${m.originalName}`
      const have = existing.get(key)
      if (m.status !== 'failed' && (!have || (m.status === 'ready' && have.status !== 'ready')))
        existing.set(key, m)
    }

  const waiting = new Map<string, string>() // media id -> file
  for (const img of opts.imageFiles) {
    const found = existing.get(`${img.purpose}:${img.file}`)
    if (found?.status === 'ready') {
      ready.set(img.file, found.id)
      summary.skipped('images')
      continue
    }
    if (found?.status === 'processing') {
      waiting.set(found.id, img.file)
      continue
    }
    try {
      if (found?.status === 'pending_upload') {
        try {
          const m = await api.completeUpload(found.id)
          if (m.status === 'ready') ready.set(img.file, m.id)
          else waiting.set(m.id, img.file)
          continue
        } catch (e) {
          if (!(e instanceof HaatbaseError) || e.code !== 'UPLOAD_MISSING') throw e
          // Never uploaded: start a new upload below.
        }
      }
      const bytes = await opts.readImage(img.file)
      const presigned = await api.presignUpload({
        purpose: img.purpose,
        filename: img.file,
        contentType: 'image/webp',
        sizeBytes: bytes.byteLength,
        alt: img.alt,
      })
      await api.putBytes(presigned.upload, bytes)
      const m = await api.completeUpload(presigned.media.id)
      summary.created('images')
      if (m.status === 'ready') ready.set(img.file, m.id)
      else waiting.set(m.id, img.file)
    } catch (error) {
      if (classifyError(error) === 'plan_limit') {
        summary.limited('images')
        summary.note(describePlanLimit('images', error as HaatbaseError))
        break
      }
      summary.failed('images', img.file, reason(error))
      opts.log(`  x ${img.file}: ${reason(error)}`)
    }
  }

  const timeout = opts.imageTimeoutMs ?? 90_000
  const started = opts.now()
  while (waiting.size > 0) {
    for (const [id, file] of [...waiting]) {
      const m = await api.getMedia(id)
      if (m.status === 'ready') {
        ready.set(file, id)
        waiting.delete(id)
      } else if (m.status === 'failed') {
        summary.failed('images', file, `processing failed: ${m.error ?? 'unknown error'}`)
        waiting.delete(id)
      }
    }
    if (waiting.size === 0) break
    if (opts.now() - started > timeout) {
      for (const file of waiting.values())
        summary.failed('images', file, 'still processing after the timeout')
      summary.note(
        `${waiting.size} image(s) were uploaded but not processed in ${Math.round(timeout / 1000)}s. Image processing needs the API worker: start it with "pnpm dev:worker" in haatbase-api, then run the seed again.`,
      )
      break
    }
    await opts.sleep(opts.pollMs ?? 1500)
  }
  opts.log(`  ${ready.size} of ${opts.imageFiles.length} images ready`)
  return ready
}

// -------------------------------------------------------------- categories

async function syncCategories(ctx: Ctx): Promise<Map<string, string>> {
  const { api, opts, summary } = ctx
  opts.log('Categories')
  const ids = new Map((await api.listCategories()).map((c) => [c.slug, c.id]))
  for (const c of categories) {
    if (ids.has(c.slug)) {
      summary.skipped('categories')
      continue
    }
    const body: Body = {
      name: c.name.en,
      slug: c.slug,
      description: c.description.en,
      sort: c.sort,
      ...(c.parent ? { parentId: ids.get(c.parent) } : {}),
      translations: { bn: { name: c.name.bn, description: c.description.bn } },
    }
    if (c.parent && !ids.get(c.parent)) {
      summary.failed('categories', c.slug, `parent "${c.parent}" does not exist`)
      continue
    }
    const r = await attempt(ctx, 'categories', c.slug, body, (b) => api.createCategory(b!))
    if (r.ok) {
      ids.set(c.slug, r.value.id)
      summary.created('categories')
      opts.log(`  + ${c.slug}`)
    } else if (r.kind === 'limit') break
  }
  return ids
}

// ---------------------------------------------------------------- products

function productBody(seed: ProductSeed, categoryIds: string[]): Body {
  return {
    title: seed.title.en,
    slug: seed.slug,
    descriptionHtml: toHtml(seed.description.en),
    status: 'active',
    tags: seed.tags,
    categoryIds,
    seo: seed.seo,
    translations: { bn: { title: seed.title.bn, description: seed.description.bn } },
    price: seed.price,
    ...(seed.compareAtPrice ? { compareAtPrice: seed.compareAtPrice } : {}),
    ...(seed.options ? {} : { sku: seed.sku }),
    stock: seed.stock,
    lowStockThreshold: seed.lowStockThreshold ?? 5,
    trackInventory: true,
    weightGrams: seed.weightGrams,
  }
}

async function syncProducts(
  ctx: Ctx,
  categoryIds: Map<string, string>,
  images: Map<string, string>,
): Promise<Map<string, string>> {
  const { api, opts, summary } = ctx
  opts.log('Products')
  const ids = new Map((await api.listProducts()).map((p) => [p.slug, p.id]))
  let stop = false
  for (const seed of products) {
    if (stop) {
      summary.limited('products')
      continue
    }
    try {
      let id = ids.get(seed.slug)
      const isNew = !id
      let detail
      if (!id) {
        const cats = seed.categories
          .map((s) => categoryIds.get(s))
          .filter((x): x is string => Boolean(x))
        const r = await attempt(ctx, 'products', seed.slug, productBody(seed, cats), (b) =>
          api.createProduct(b!),
        )
        if (!r.ok) {
          if (r.kind === 'limit') stop = true
          continue
        }
        detail = r.value
        id = detail.id
        ids.set(seed.slug, id)
      } else detail = await api.getProduct(id)

      const imageIds = seed.images
        .map((_, i) => images.get(productImageFile(seed.slug, i + 1)))
        .filter((x): x is string => Boolean(x))
      let work = planProductWork(detail, {
        options: Boolean(seed.options),
        images: imageIds.length > 0,
      })
      let did = false
      if (work.setOptions && seed.options) {
        detail = await api.setOptions(id, seed.options)
        work = planProductWork(detail, { options: true, images: imageIds.length > 0 })
        did = true
      }
      if (seed.options && seed.variant) {
        const names = seed.options.map((o) => o.name)
        for (const values of cartesian(seed.options)) {
          const variant = findVariant(work.variantsToConfigure, names, values)
          if (!variant) continue
          const plan = seed.variant(values)
          await api.patchVariant(id, variant.id, {
            sku: variantSku(seed.sku, values),
            price: plan.price,
            compareAtPrice: plan.compareAtPrice ?? null,
            stock: plan.stock,
            lowStockThreshold: seed.lowStockThreshold ?? 5,
            trackInventory: true,
            weightGrams: plan.weightGrams ?? seed.weightGrams,
          })
          did = true
        }
      }
      if (work.needsMedia) {
        await api.setProductMedia(
          id,
          imageIds.map((mediaId, position) => ({ mediaId, alt: seed.title.en, position })),
        )
        did = true
      }
      if (isNew) {
        summary.created('products')
        opts.log(`  + ${seed.slug}`)
      } else if (did) {
        summary.skipped('products')
        summary.note(
          `Resumed a half-finished product: ${seed.slug} (added its variants or images).`,
        )
        opts.log(`  ~ ${seed.slug}: resumed`)
      } else summary.skipped('products')
    } catch (error) {
      summary.failed('products', seed.slug, reason(error))
      opts.log(`  x ${seed.slug}: ${reason(error)}`)
    }
  }
  return ids
}

// -------------------------------------------------------------- collections

async function syncCollections(ctx: Ctx, productIds: Map<string, string>) {
  const { api, opts, summary } = ctx
  opts.log('Collections')
  const existing = await api.listCollections()
  const ids = new Map(existing.map((c) => [c.slug, c.id]))
  for (const c of collections) {
    try {
      let id = ids.get(c.slug)
      if (!id) {
        const r = await attempt(
          ctx,
          'collections',
          c.slug,
          {
            title: c.title,
            slug: c.slug,
            description: c.description,
            sort: c.sort,
            type: 'manual',
            translations: { bn: c.bn },
          },
          (b) => api.createCollection(b!),
        )
        if (!r.ok) continue
        id = r.value.id
        summary.created('collections')
        opts.log(`  + ${c.slug}`)
      } else {
        // Collections made before the API took translations have none: fill them in.
        const bn = existing.find((e) => e.slug === c.slug)?.translations?.bn
        const empty = !bn || Object.values(bn).every((v) => !v)
        if (ctx.translations && (empty || opts.force)) {
          const r = await attempt(ctx, 'collections', c.slug, { translations: { bn: c.bn } }, (b) =>
            api.updateCollection(id!, b!),
          )
          if (r.ok) {
            summary.created('collection translations')
            opts.log(`  ~ ${c.slug}: added Bengali text`)
          } else continue
        } else summary.skipped('collections')
      }
      const wanted = c.products.map((s) => productIds.get(s)).filter((x): x is string => Boolean(x))
      const have = await api.collectionMembers(id)
      const missing = wanted.filter((w) => !have.includes(w))
      if (missing.length > 0) {
        // PUT replaces the membership, so keep whatever the vendor added.
        await api.setCollectionProducts(id, [...wanted, ...have.filter((h) => !wanted.includes(h))])
        summary.created('memberships', missing.length)
      } else summary.skipped('memberships', wanted.length)
    } catch (error) {
      summary.failed('collections', c.slug, reason(error))
    }
  }
}

// ------------------------------------------------------------------- store

export function desiredStore(
  translations: boolean,
  media: Record<string, string>,
): Record<string, Json> {
  const out: Record<string, Json> = {
    tagline: storeInfo.tagline.en,
    description: storeInfo.description.en,
    contact: storeInfo.contact,
    businessHours: storeInfo.businessHours,
    social: storeInfo.social,
    theme: storeInfo.theme,
    seo: storeInfo.seo,
    announcementBar: { enabled: true, text: storeInfo.announcement.en, url: null },
    policies: {
      returns: policies.returns.en,
      shipping: policies.shipping.en,
      privacy: policies.privacy.en,
      terms: policies.terms.en,
    },
    checkout: storeInfo.checkout,
    ...media,
  }
  if (translations) {
    out.supportedLocales = storeInfo.locales
    out.translations = {
      bn: {
        tagline: storeInfo.tagline.bn,
        description: storeInfo.description.bn,
        announcement: storeInfo.announcement.bn,
        'policies.returns': policies.returns.bn,
        'policies.shipping': policies.shipping.bn,
        'policies.privacy': policies.privacy.bn,
        'policies.terms': policies.terms.bn,
      },
    }
  }
  return out
}

/**
 * Translations are only accepted for locales the store supports (a 400 with no
 * useful details otherwise, API_FEEDBACK 20), so this runs before anything
 * with Bengali text.
 */
async function syncLocales(ctx: Ctx) {
  const { api, opts, summary } = ctx
  if (!ctx.translations) return
  try {
    const current = await api.getStore()
    const have = Array.isArray(current.supportedLocales)
      ? (current.supportedLocales as string[])
      : []
    const want = [...new Set([...have, ...storeInfo.locales])]
    if (want.length === have.length) return
    await api.patchStore({ supportedLocales: want })
    opts.log('Store locales: en, bn')
  } catch (error) {
    if (classifyError(error) === 'feature_not_in_plan') {
      ctx.translations = false
      summary.note(NO_TRANSLATIONS_NOTE)
    } else summary.failed('store sections', 'supportedLocales', reason(error))
  }
}

async function syncStore(ctx: Ctx, images: Map<string, string>) {
  const { api, opts, summary } = ctx
  opts.log('Store')
  try {
    const media: Record<string, string> = {}
    for (const [key, file] of Object.entries(BRAND_FILES)) {
      const id = images.get(file)
      if (id) media[key] = id
    }
    const current = await api.getStore()
    let desired = desiredStore(ctx.translations, media)
    let { patch } = buildStorePatch({ current, desired, force: opts.force })
    const total = Object.keys(desired).length
    const send = async () => {
      if (Object.keys(patch).length > 0) await api.patchStore(patch as Body)
    }
    try {
      await send()
    } catch (e) {
      if (classifyError(e) !== 'feature_not_in_plan') throw e
      ctx.translations = false
      summary.note(NO_TRANSLATIONS_NOTE)
      desired = desiredStore(false, media)
      ;({ patch } = buildStorePatch({ current, desired, force: opts.force }))
      await send()
    }
    const filled = Object.keys(patch)
    summary.created('store sections', filled.length)
    summary.skipped('store sections', Math.max(0, total - filled.length))
    if (filled.length) opts.log(`  filled: ${filled.join(', ')}`)
    else opts.log('  nothing to fill')
  } catch (error) {
    summary.failed('store sections', 'PATCH /v1/admin/store', reason(error))
  }
}

// ------------------------------------------------- pages, shipping, coupons

async function syncPages(ctx: Ctx) {
  const { api, opts, summary } = ctx
  opts.log('Pages')
  const have = new Set((await api.listPages()).map((p) => p.slug))
  for (const p of pages) {
    if (have.has(p.slug)) {
      summary.skipped('pages')
      continue
    }
    const body: Body = {
      slug: p.slug,
      title: p.title.en,
      bodyHtml: p.body.en,
      status: 'published',
      sort: p.sort,
      seo: { title: p.title.en, description: p.seoDescription },
      translations: { bn: { title: p.title.bn, bodyHtml: p.body.bn } },
    }
    const r = await attempt(ctx, 'pages', p.slug, body, (b) => api.createPage(b!))
    if (r.ok) {
      summary.created('pages')
      opts.log(`  + ${p.slug}`)
    } else if (r.kind === 'limit') break
  }
}

async function syncShipping(ctx: Ctx) {
  const { api, opts, summary } = ctx
  opts.log('Shipping')
  const zones = await api.listZones()
  for (const z of shipping.zones) {
    try {
      let zone = zones.find((x) => x.name === z.name)
      if (!zone) {
        const r = await attempt(
          ctx,
          'shipping zones',
          z.name,
          { name: z.name, countries: ['BD'], regions: z.regions, sort: z.sort },
          (b) => api.createZone(b!),
        )
        if (!r.ok) continue
        zone = { ...r.value, rates: r.value.rates ?? [] }
        summary.created('shipping zones')
        opts.log(`  + ${z.name}`)
      } else summary.skipped('shipping zones')
      if (zone.rates.some((r) => r.name === z.rate.name)) {
        summary.skipped('shipping rates')
        continue
      }
      const r = await attempt(
        ctx,
        'shipping rates',
        `${z.name} / ${z.rate.name}`,
        { type: 'flat', ...z.rate, codAllowed: true },
        (b) => api.createRate(zone.id, b!),
      )
      if (r.ok) summary.created('shipping rates')
    } catch (error) {
      summary.failed('shipping zones', z.name, reason(error))
    }
  }
}

async function syncCoupons(ctx: Ctx) {
  const { api, opts, summary } = ctx
  opts.log('Coupons')
  const have = new Set((await api.listCoupons()).map((c) => c.code.toUpperCase()))
  for (const c of coupons) {
    if (have.has(c.code)) {
      summary.skipped('coupons')
      continue
    }
    try {
      await api.createCoupon({ ...c, status: 'active', appliesTo: 'all' })
      summary.created('coupons')
      opts.log(`  + ${c.code}`)
    } catch (error) {
      if (classifyError(error) === 'feature_not_in_plan')
        summary.note(
          'The plan has no coupons (403 FEATURE_NOT_IN_PLAN), so the coupon was left out.',
        )
      else if (classifyError(error) === 'plan_limit') {
        summary.limited('coupons')
        summary.note(describePlanLimit('the coupon', error as HaatbaseError))
      } else summary.failed('coupons', c.code, reason(error))
    }
  }
}

// -------------------------------------------------------------------- main

export async function runSeed(api: SeedApi, opts: SeedOptions): Promise<Summary> {
  const summary = new Summary()
  const ctx: Ctx = { api, opts, summary, translations: true }

  try {
    const ent = await api.entitlements()
    if (ent['multi_language.enabled'] === false) {
      ctx.translations = false
      summary.note(NO_TRANSLATIONS_NOTE)
    }
    const maxProducts = ent['products.max']
    if (typeof maxProducts === 'number' && maxProducts >= 0 && maxProducts < products.length)
      summary.note(`The plan allows ${maxProducts} products; the seed has ${products.length}.`)
  } catch (error) {
    // Not fatal: every create reports its own plan errors.
    opts.log(`Could not read the plan's entitlements (${reason(error)}); continuing.`)
  }

  const section = async <T>(name: string, run: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await run()
    } catch (error) {
      summary.failed(name, 'section', reason(error))
      opts.log(`  x ${name}: ${reason(error)}`)
      return fallback
    }
  }

  await syncLocales(ctx)
  const images = await section('images', () => syncImages(ctx), new Map<string, string>())
  const categoryIds = await section(
    'categories',
    () => syncCategories(ctx),
    new Map<string, string>(),
  )
  const productIds = await section(
    'products',
    () => syncProducts(ctx, categoryIds, images),
    new Map<string, string>(),
  )
  await section('collections', () => syncCollections(ctx, productIds), undefined)
  await syncStore(ctx, images)
  await section('pages', () => syncPages(ctx), undefined)
  await section('shipping zones', () => syncShipping(ctx), undefined)
  await section('coupons', () => syncCoupons(ctx), undefined)
  return summary
}
