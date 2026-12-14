import { describe, expect, it } from 'vitest'
import {
  categoryFormSchema,
  categoryFormValues,
  collectionFormSchema,
  emptyCategoryForm,
  emptyCollectionForm,
  toCategoryBody,
  toCollectionBody,
} from './taxonomy-form'
import type { CategoryNode } from './types'

describe('category form', () => {
  const ok = { ...emptyCategoryForm(), name: 'Kitchen' }
  it('needs a name and a clean slug', () => {
    expect(categoryFormSchema.safeParse(ok).success).toBe(true)
    expect(categoryFormSchema.safeParse({ ...ok, name: ' ' }).success).toBe(false)
    expect(categoryFormSchema.safeParse({ ...ok, slug: 'Not Ok' }).success).toBe(false)
    expect(categoryFormSchema.safeParse({ ...ok, sort: '1.5' }).success).toBe(false)
  })
  it('says top level with null, and moves with an id', () => {
    expect(toCategoryBody(ok, false)).toEqual({
      name: 'Kitchen',
      parentId: null,
      description: null,
    })
    expect(
      toCategoryBody({ ...ok, parentId: 'p1', sort: '3', slug: 'kitchen' }, false),
    ).toMatchObject({
      parentId: 'p1',
      sort: 3,
      slug: 'kitchen',
    })
  })
  it('adds Bengali only when allowed and filled', () => {
    const v = { ...ok, bnName: 'রান্নাঘর' }
    expect(toCategoryBody(v, true)).toMatchObject({ translations: { bn: { name: 'রান্নাঘর' } } })
    expect('translations' in toCategoryBody(v, false)).toBe(false)
  })
  it('clears the Bengali text of a saved category when its boxes are emptied', () => {
    const current = { translations: { bn: { name: 'রান্নাঘর', description: 'সব' } } }
    expect(toCategoryBody(ok, true, current)).toMatchObject({ translations: {} })
    expect(toCategoryBody({ ...ok, bnName: 'রান্না' }, true, current).translations).toEqual({
      bn: { name: 'রান্না' },
    })
    expect('translations' in toCategoryBody(ok, false, current)).toBe(false)
  })
  it('fills the form from a category', () => {
    const c = {
      name: 'A',
      slug: 'a',
      parentId: 'p',
      description: null,
      sort: 2,
      translations: { bn: { name: 'ক' } },
    } as unknown as CategoryNode
    expect(categoryFormValues(c)).toMatchObject({
      parentId: 'p',
      sort: '2',
      bnName: 'ক',
      description: '',
    })
  })
})

describe('collection form', () => {
  it('needs a title', () => {
    expect(collectionFormSchema.safeParse(emptyCollectionForm).success).toBe(false)
    expect(collectionFormSchema.safeParse({ ...emptyCollectionForm, title: 'Gifts' }).success).toBe(
      true,
    )
  })
  it('builds the body', () => {
    expect(
      toCollectionBody({ ...emptyCollectionForm, title: 'Gifts', bnTitle: 'উপহার' }, true),
    ).toEqual({
      title: 'Gifts',
      description: null,
      translations: { bn: { title: 'উপহার' } },
    })
  })
  it('clears the Bengali text of a saved collection when its boxes are emptied', () => {
    const v = { ...emptyCollectionForm, title: 'Gifts' }
    const current = { translations: { bn: { title: 'উপহার' } } }
    expect(toCollectionBody(v, true, current).translations).toEqual({})
  })
})
