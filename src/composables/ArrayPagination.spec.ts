import { describe, expect, test } from 'vitest'
import { ref, shallowRef } from 'vue'
import { useArrayPagination } from './ArrayPagination'

describe('composables/ArrayPagination', () => {
  test('slices the requested page', () => {
    const items = ref([1, 2, 3, 4, 5])
    const page = ref(2)
    const { paginatedResults, pageCount } = useArrayPagination(items, 2, page)

    expect(paginatedResults.value).toEqual([3, 4])
    expect(pageCount.value).toBe(3)
  })

  test('returns everything when the page size is -1', () => {
    const items = ref([1, 2, 3])
    const { paginatedResults } = useArrayPagination(items, -1)

    expect(paginatedResults.value).toEqual([1, 2, 3])
  })

  test('keeps the same array instance while the visible content is unchanged', () => {
    const a = { id: 'a' }
    const b = { id: 'b' }
    const c = { id: 'c' }
    const items = shallowRef([a, b, c])
    const { paginatedResults } = useArrayPagination(items, 2)

    const first = paginatedResults.value
    // New outer array (as produced by each poll), same visible items
    items.value = [a, b, c]
    expect(paginatedResults.value).toBe(first)

    // Change outside of the visible page
    items.value = [a, b, { id: 'c2' }]
    expect(paginatedResults.value).toBe(first)
  })

  test('returns a new array when a visible item changes', () => {
    const a = { id: 'a' }
    const b = { id: 'b' }
    const items = shallowRef([a, b])
    const { paginatedResults } = useArrayPagination(items, 2)

    const first = paginatedResults.value
    items.value = [a, { id: 'b2' }]

    expect(paginatedResults.value).not.toBe(first)
    expect(paginatedResults.value).toHaveLength(2)
  })
})
