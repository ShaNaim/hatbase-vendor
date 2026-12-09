import type { CategoryNode } from './types'

export type FlatCategory = {
  id: string
  name: string
  depth: number
  label: string
  parentId: string | null
}

/** The tree as one list, parents before children, with a label such as "Home › Kitchen". */
export function flattenCategories(
  nodes: readonly CategoryNode[],
  trail: string[] = [],
): FlatCategory[] {
  const out: FlatCategory[] = []
  for (const n of nodes) {
    const names = [...trail, n.name]
    out.push({
      id: n.id,
      name: n.name,
      depth: trail.length,
      label: names.join(' › '),
      parentId: n.parentId,
    })
    out.push(...flattenCategories(n.children ?? [], names))
  }
  return out
}

/** The ids of a category and everything below it. A category cannot move under one of these. */
export function selfAndDescendants(nodes: readonly CategoryNode[], id: string): Set<string> {
  const out = new Set<string>()
  const collect = (n: CategoryNode) => {
    out.add(n.id)
    for (const c of n.children ?? []) collect(c)
  }
  const find = (list: readonly CategoryNode[]): CategoryNode | undefined => {
    for (const n of list) {
      if (n.id === id) return n
      const hit = find(n.children ?? [])
      if (hit) return hit
    }
    return undefined
  }
  const root = find(nodes)
  if (root) collect(root)
  return out
}

/** How many levels the subtree under `id` has (the node itself is 1). The API allows 5 in all. */
export function subtreeHeight(nodes: readonly CategoryNode[], id: string): number {
  const height = (n: CategoryNode): number => 1 + Math.max(0, ...(n.children ?? []).map(height))
  const find = (list: readonly CategoryNode[]): CategoryNode | undefined => {
    for (const n of list) {
      if (n.id === id) return n
      const hit = find(n.children ?? [])
      if (hit) return hit
    }
    return undefined
  }
  const node = find(nodes)
  return node ? height(node) : 1
}

export const MAX_CATEGORY_DEPTH = 5

/** The parents a category may be moved under: not itself, not below itself, and not too deep. */
export function parentChoices(nodes: readonly CategoryNode[], movingId?: string): FlatCategory[] {
  const flat = flattenCategories(nodes)
  if (!movingId) return flat.filter((c) => c.depth + 1 < MAX_CATEGORY_DEPTH)
  const blocked = selfAndDescendants(nodes, movingId)
  const height = subtreeHeight(nodes, movingId)
  return flat.filter((c) => !blocked.has(c.id) && c.depth + 1 + height <= MAX_CATEGORY_DEPTH)
}
