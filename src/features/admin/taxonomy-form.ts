import { z } from 'zod'
import { parseCount } from './money'
import { SLUG } from './product-logic'
import { translationsPatch } from './settings-common'
import type { CategoryNode, CollectionRow } from './types'

const slugField = z
  .string()
  .trim()
  .max(80, 'Use at most 80 characters.')
  .refine((v) => v === '' || SLUG.test(v), 'Use lowercase letters, digits and single dashes.')
const sortField = z
  .string()
  .trim()
  .refine(
    (v) => v === '' || parseCount(v, 100000) !== null,
    'Enter a whole number, or leave empty.',
  )

export const categoryFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Use at most 120 characters.'),
  slug: slugField,
  parentId: z.string(),
  description: z.string().trim().max(2000, 'Use at most 2000 characters.'),
  sort: sortField,
  bnName: z.string().trim().max(120, 'Use at most 120 characters.'),
  bnDescription: z.string().trim().max(2000, 'Use at most 2000 characters.'),
})
export type CategoryFormValues = z.infer<typeof categoryFormSchema>

export const emptyCategoryForm = (parentId = ''): CategoryFormValues => ({
  name: '',
  slug: '',
  parentId,
  description: '',
  sort: '',
  bnName: '',
  bnDescription: '',
})

export function categoryFormValues(c: CategoryNode): CategoryFormValues {
  const bn = (c.translations as Record<string, { name?: string; description?: string }>).bn ?? {}
  return {
    name: c.name,
    slug: c.slug,
    parentId: c.parentId ?? '',
    description: c.description ?? '',
    sort: String(c.sort),
    bnName: bn.name ?? '',
    bnDescription: bn.description ?? '',
  }
}

/** Create or update body. `parentId` is null for a top-level category, which is how a move to the top is said. */
export function toCategoryBody(
  v: CategoryFormValues,
  multiLanguage: boolean,
  current?: Pick<CategoryNode, 'translations'>,
) {
  return {
    name: v.name,
    ...(v.slug ? { slug: v.slug } : {}),
    parentId: v.parentId === '' ? null : v.parentId,
    description: v.description === '' ? null : v.description,
    ...(v.sort !== '' ? { sort: parseCount(v.sort, 100000) as number } : {}),
    ...translationsPatch(
      { name: v.bnName, description: v.bnDescription },
      multiLanguage,
      current?.translations,
    ),
  }
}

export const collectionFormSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title.').max(120, 'Use at most 120 characters.'),
  slug: slugField,
  description: z.string().trim().max(2000, 'Use at most 2000 characters.'),
  sort: sortField,
  bnTitle: z.string().trim().max(120, 'Use at most 120 characters.'),
  bnDescription: z.string().trim().max(2000, 'Use at most 2000 characters.'),
})
export type CollectionFormValues = z.infer<typeof collectionFormSchema>

export const emptyCollectionForm: CollectionFormValues = {
  title: '',
  slug: '',
  description: '',
  sort: '',
  bnTitle: '',
  bnDescription: '',
}

export function collectionFormValues(c: CollectionRow): CollectionFormValues {
  const bn = (c.translations as Record<string, { title?: string; description?: string }>).bn ?? {}
  return {
    title: c.title,
    slug: c.slug,
    description: c.description ?? '',
    sort: String(c.sort),
    bnTitle: bn.title ?? '',
    bnDescription: bn.description ?? '',
  }
}

export function toCollectionBody(
  v: CollectionFormValues,
  multiLanguage: boolean,
  current?: Pick<CollectionRow, 'translations'>,
) {
  return {
    title: v.title,
    ...(v.slug ? { slug: v.slug } : {}),
    description: v.description === '' ? null : v.description,
    ...(v.sort !== '' ? { sort: parseCount(v.sort, 100000) as number } : {}),
    ...translationsPatch(
      { title: v.bnTitle, description: v.bnDescription },
      multiLanguage,
      current?.translations,
    ),
  }
}
