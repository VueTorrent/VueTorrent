import comparators from './comparators'
import type { Category } from '@/types/qbit/models'
import type { CategoryNode } from '@/types/vuetorrent'

const SEPARATOR = '/'

export function isCategoryOrDescendant(category: string, ancestor: string) {
  return category === ancestor || category.startsWith(ancestor + SEPARATOR)
}

function compareCategoryNames(a: string, b: string) {
  return comparators.arrayText.asc(a.split(SEPARATOR), b.split(SEPARATOR))
}

function makeNode(category: Category, ownCount: number, parent?: CategoryNode): CategoryNode {
  return {
    ...category,
    shortName: parent ? category.name.slice(parent.name.length + SEPARATOR.length) : category.name,
    parent: parent?.name,
    ownCount,
    count: ownCount,
    children: [],
  }
}

/**
 * Build the category tree.
 * A category is attached to its nearest existing ancestor, or becomes a root if it has none.
 * When `nested` is false, every category is a root with its own count only.
 */
export function buildCategoryTree(categories: Category[], ownCounts: Record<string, number>, nested: boolean): CategoryNode[] {
  if (!nested) {
    return categories.map(category => makeNode(category, ownCounts[category.name] ?? 0))
  }

  const sorted = [...categories].sort((a, b) => compareCategoryNames(a.name, b.name))
  const roots: CategoryNode[] = []
  const nodes: CategoryNode[] = []
  const nodesByName = new Map<string, CategoryNode>()
  const ancestors: CategoryNode[] = []

  for (const category of sorted) {
    while (ancestors.length > 0 && !isCategoryOrDescendant(category.name, ancestors[ancestors.length - 1].name)) {
      ancestors.pop()
    }

    const parent = ancestors[ancestors.length - 1]
    const node = makeNode(category, ownCounts[category.name] ?? 0, parent)
    if (parent) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
    nodes.push(node)
    nodesByName.set(node.name, node)
    ancestors.push(node)
  }

  // Descendants always follow their ancestor, so a reverse pass sees every child's final count before its parent.
  for (let i = nodes.length - 1; i >= 0; i--) {
    const parentName = nodes[i].parent
    if (parentName !== undefined) nodesByName.get(parentName)!.count += nodes[i].count
  }

  return roots
}

export function flattenCategoryTree(tree: CategoryNode[]): CategoryNode[] {
  const result: CategoryNode[] = []
  const stack = [...tree].reverse()
  while (stack.length > 0) {
    const node = stack.pop()!
    result.push(node)
    for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i])
  }
  return result
}
