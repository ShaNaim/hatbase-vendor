import { describe, expect, it } from 'vitest'
import {
  flattenCategories,
  parentChoices,
  selfAndDescendants,
  subtreeHeight,
} from './category-logic'
import type { CategoryNode } from './types'

const n = (id: string, parentId: string | null, children: CategoryNode[] = []) =>
  ({ id, name: id.toUpperCase(), parentId, children }) as unknown as CategoryNode

const tree = [n('a', null, [n('b', 'a', [n('c', 'b')]), n('d', 'a')]), n('e', null)]

describe('category logic', () => {
  it('flattens with labels and depth', () => {
    const flat = flattenCategories(tree)
    expect(flat.map((c) => c.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(flat[2]).toMatchObject({ depth: 2, label: 'A › B › C' })
  })
  it('finds a node and everything below it', () => {
    expect([...selfAndDescendants(tree, 'b')].sort()).toEqual(['b', 'c'])
    expect([...selfAndDescendants(tree, 'zz')]).toEqual([])
  })
  it('measures a subtree', () => {
    expect(subtreeHeight(tree, 'a')).toBe(3)
    expect(subtreeHeight(tree, 'e')).toBe(1)
  })
  it('never offers itself or a descendant as a parent', () => {
    expect(parentChoices(tree, 'a').map((c) => c.id)).toEqual(['e'])
    expect(parentChoices(tree, 'b').map((c) => c.id)).toEqual(['a', 'd', 'e'])
  })
  it('keeps a moved subtree within five levels', () => {
    const deep = [
      n('1', null, [n('2', '1', [n('3', '2', [n('4', '3')])])]),
      n('x', null, [n('y', 'x')]),
    ]
    // moving "x" (height 2) under "4" (depth 3) would reach level 6
    expect(parentChoices(deep, 'x').map((c) => c.id)).not.toContain('4')
    expect(parentChoices(deep, 'x').map((c) => c.id)).toContain('3')
    // a new category (height 1) may go under "4" (depth 3 -> level 5), not under a level-5 node
    expect(parentChoices(deep).map((c) => c.id)).toContain('4')
  })
})
