import { describe, expect, test } from 'vitest'
import { sortFromPrevious } from './sort'

type Item = { id: string; value: number }

function keyOf(item: Item) {
  return item.id
}

// Total order: ties on `value` are broken by id, like the torrent sort breaks them on the hash
function compare(a: Item, b: Item) {
  return a.value - b.value || a.id.localeCompare(b.id)
}

function makeItems(count: number, seed = 1): Item[] {
  let state = seed
  function next() {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
  return Array.from({ length: count }, (_, i) => ({ id: `item-${i}`, value: Math.floor(next() * 50) }))
}

describe('helpers/sort/sortFromPrevious', () => {
  test('sorts like a plain sort when there is no previous result', () => {
    const items = makeItems(200)

    expect(sortFromPrevious(items, [], keyOf, compare)).toEqual([...items].sort(compare))
  })

  test('does not mutate its inputs', () => {
    const items = makeItems(50)
    const previous = [...items].sort(compare)
    const itemsCopy = [...items]
    const previousCopy = [...previous]

    sortFromPrevious(items, previous, keyOf, compare)

    expect(items).toEqual(itemsCopy)
    expect(previous).toEqual(previousCopy)
  })

  test('gives the same result as a plain sort across successive updates', () => {
    let items = makeItems(300, 7)
    let previous = sortFromPrevious(items, [], keyOf, compare)

    for (let round = 0; round < 25; round++) {
      // A few items change value (new objects, like changed torrents), a few appear, a few disappear, the rest is untouched
      items = items
        .filter((_, i) => (i + round) % 40 !== 0)
        .map((item, i) => ((i * 31 + round) % 17 === 0 ? { ...item, value: (item.value + round * 7) % 50 } : item))
        .concat({ id: `new-${round}`, value: round % 50 })
        // arrive in a different order than the previous result, as they do from the server
        .reverse()

      const result = sortFromPrevious(items, previous, keyOf, compare)

      expect(result).toEqual([...items].sort(compare))
      previous = result
    }
  })

  test('keeps every item even when two share a key', () => {
    const items: Item[] = [
      { id: 'a', value: 2 },
      { id: 'a', value: 1 },
      { id: 'b', value: 3 },
    ]
    const previous = [{ id: 'a', value: 5 }]

    expect(sortFromPrevious(items, previous, keyOf, compare)).toHaveLength(3)
  })

  test('is cheaper than a plain sort when the order barely changed', () => {
    const items = makeItems(3000, 3)
    const previous = [...items].sort(compare)
    // one torrent changes
    const changed = items.map(item => (item.id === 'item-10' ? { ...item, value: 49 } : item))

    let seededComparisons = 0
    sortFromPrevious(changed, previous, keyOf, (a, b) => (seededComparisons++, compare(a, b)))
    let plainComparisons = 0
    ;[...changed].sort((a, b) => (plainComparisons++, compare(a, b)))

    expect(seededComparisons).toBeLessThan(plainComparisons / 3)
  })
})
