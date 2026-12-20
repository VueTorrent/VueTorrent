import type { TreeRow } from '@/types/vuetorrent'

export interface FlattenTreeOptions<T> {
  getKey: (node: T) => string
  getChildren: (node: T) => T[]
  isExpanded: (key: string) => boolean
}

/** Flatten a nested tree into the rows that are currently visible. */
export function flattenTree<T>(roots: T[], options: FlattenTreeOptions<T>): TreeRow<T>[] {
  const { getKey, getChildren, isExpanded } = options
  const rows: TreeRow<T>[] = []

  function visit(node: T, depth: number, parentKey?: string) {
    const key = getKey(node)
    const children = getChildren(node)
    const expandable = children.length > 0
    const expanded = expandable && isExpanded(key)

    rows.push({ node, key, parentKey, depth, expandable, expanded })

    if (expanded) {
      for (const child of children) visit(child, depth + 1, key)
    }
  }

  for (const root of roots) visit(root, 0)
  return rows
}
