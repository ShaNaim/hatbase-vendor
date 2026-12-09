import { z } from 'zod'
import { BN, mergeTranslations, orNull, text } from './settings-common'
import { parseCount } from './money'
import type { PageBody, PageRow } from './types'

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** "Our Story!" -> "our-story". For the suggestion in the slug box. */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export const pageSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Enter a title.')
    .max(200, 'The title can have at most 200 characters.'),
  slug: z
    .string()
    .trim()
    .min(1, 'Enter the address of the page.')
    .max(80, 'The address can have at most 80 characters.')
    .regex(SLUG, 'Use lowercase letters, digits and single dashes, like our-story.'),
  bodyHtml: z.string().max(200_000, 'The page can have at most 200,000 characters.'),
  status: z.enum(['draft', 'published']),
  seoTitle: text('The search title', 70),
  seoDescription: text('The search description', 320),
  sort: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || parseCount(v, 100_000) !== null,
      'Use a whole number from 0 to 100000, or leave empty.',
    ),
  bnTitle: text('The Bengali title', 200),
  bnBody: z.string().max(200_000, 'The Bengali text is too long.'),
})
export type PageFormValues = z.infer<typeof pageSchema>

export const emptyPage: PageFormValues = {
  title: '',
  slug: '',
  bodyHtml: '',
  status: 'draft',
  seoTitle: '',
  seoDescription: '',
  sort: '',
  bnTitle: '',
  bnBody: '',
}

export function pageFormValues(p: PageRow): PageFormValues {
  const seo = 'title' in p.seo ? p.seo : null
  return {
    title: p.title,
    slug: p.slug,
    bodyHtml: p.bodyHtml,
    status: p.status,
    seoTitle: seo?.title ?? '',
    seoDescription: seo?.description ?? '',
    sort: String(p.sort),
    bnTitle: p.translations?.[BN]?.title ?? '',
    bnBody: p.translations?.[BN]?.bodyHtml ?? '',
  }
}

/** The create body, or the patch when `current` is given (translations merge into the stored ones). */
export function toPageBody(
  v: PageFormValues,
  options: { translate: boolean; current?: PageRow },
): PageBody {
  const body: PageBody = {
    slug: v.slug.trim(),
    title: v.title.trim(),
    bodyHtml: v.bodyHtml,
    status: v.status,
    seo: { title: orNull(v.seoTitle), description: orNull(v.seoDescription) },
    sort: v.sort.trim() === '' ? 0 : (parseCount(v.sort, 100_000) ?? 0),
  }
  if (options.translate)
    body.translations = mergeTranslations(options.current?.translations, BN, {
      title: v.bnTitle,
      bodyHtml: v.bnBody,
    })
  return body
}
