import { describe, expect, test } from 'vitest'
import { addPinnedSection, filterOutPinnedCopies, sortPinnedFirst, toSourceValue } from './pinned'

function isPinned(item: { value: string }) {
  return item.value === 'b' || item.value === 'c'
}
const items = ['a', 'b', 'c'].map(value => ({ value }))

describe('helpers/pinned', () => {
  test('sortPinnedFirst keeps the order within each group', () => {
    expect(sortPinnedFirst(items, isPinned).map(item => item.value)).toEqual(['b', 'c', 'a'])
  })

  test('addPinnedSection lists pinned items twice and flags the section bounds', () => {
    const result = addPinnedSection(items, isPinned)

    expect(result).toEqual([
      { value: 0, sourceValue: 'b', isFirstPinned: true, isLastPinned: false },
      { value: 1, sourceValue: 'c', isFirstPinned: false, isLastPinned: true },
      ...items,
    ])
    expect(result.map(item => toSourceValue(result, item.value))).toEqual(['b', 'c', 'a', 'b', 'c'])
  })

  test('toSourceValue keeps a value that no item holds', () => {
    expect(toSourceValue(addPinnedSection(items, isPinned), 'typed')).toBe('typed')
  })

  test('addPinnedSection adds nothing when nothing is pinned', () => {
    expect(addPinnedSection(items, () => false)).toEqual(items)
  })

  test('filterOutPinnedCopies hides pinned copies and matches ignoring case', () => {
    expect(filterOutPinnedCopies('Movies', 'mov', { raw: { sourceValue: 'Movies' } })).toBe(-1)
    expect(filterOutPinnedCopies('Movies', 'VIE', { raw: {} })).toBe(2)
  })
})
