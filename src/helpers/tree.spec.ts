import { describe, expect, it } from 'vitest'
import { flattenTree } from './tree'

interface Item {
  id: string
  children?: Item[]
}

function item(id: string, children?: Item[]): Item {
  return { id, children }
}

const roots = [item('b', [item('b2'), item('b1', [item('b1a')])]), item('a')]

function flatten(open: string[]) {
  return flattenTree(roots, {
    getKey: n => n.id,
    getChildren: n => n.children ?? [],
    isExpanded: key => open.includes(key),
  })
}

describe('flattenTree', () => {
  it('returns only the roots when nothing is expanded', () => {
    const rows = flatten([])
    expect(rows.map(r => r.key)).toEqual(['b', 'a'])
    expect(rows.map(r => r.expandable)).toEqual([true, false])
    expect(rows.every(r => !r.expanded && r.depth === 0 && r.parentKey === undefined)).toBe(true)
  })

  it('includes the children of expanded nodes with depth and parent, in the order given', () => {
    const rows = flatten(['b', 'b1'])
    expect(rows.map(r => [r.key, r.depth, r.parentKey])).toEqual([
      ['b', 0, undefined],
      ['b2', 1, 'b'],
      ['b1', 1, 'b'],
      ['b1a', 2, 'b1'],
      ['a', 0, undefined],
    ])
    expect(rows[0].expanded).toBe(true)
  })

  it('ignores the expanded state of leaves', () => {
    const rows = flatten(['a'])
    expect(rows.map(r => r.key)).toEqual(['b', 'a'])
    expect(rows[1]).toMatchObject({ expandable: false, expanded: false })
  })

  it('treats a node with an empty children list as a leaf', () => {
    const rows = flattenTree([item('x', [])], { getKey: n => n.id, getChildren: n => n.children ?? [], isExpanded: () => true })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ expandable: false, expanded: false })
  })

  it('keeps the node reference in each row', () => {
    expect(flatten([])[0].node).toBe(roots[0])
  })
})
