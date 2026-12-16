/**
 * Sort `items`, starting from the order they had in `previous`.
 *
 * Polling changes a handful of items between two sorts, so the previous order is almost the right one. Array.prototype.sort is a TimSort,
 * which detects already ordered runs and finishes a nearly sorted input in roughly `n` comparisons instead of `n log n`.
 *
 * The result is the same as `[...items].sort(compare)` as long as `compare` is a total order (it never returns 0 for two distinct items),
 * since the order then doesn't depend on the arrangement the sort starts from.
 *
 * @param keyOf a unique, stable identifier of an item, used to find where it was in `previous`
 */
export function sortFromPrevious<T>(items: readonly T[], previous: readonly T[], keyOf: (item: T) => string, compare: (a: T, b: T) => number): T[] {
  if (previous.length === 0) {
    return items.slice().sort(compare)
  }

  const previousPosition = new Map<string, number>()
  for (let i = 0; i < previous.length; i++) {
    previousPosition.set(keyOf(previous[i]), i)
  }

  const slots: (T | undefined)[] = new Array(previous.length)
  const added: T[] = []
  for (const item of items) {
    const position = previousPosition.get(keyOf(item))
    if (position === undefined || slots[position] !== undefined) {
      added.push(item)
    } else {
      slots[position] = item
    }
  }

  const seeded: T[] = []
  for (const item of slots) {
    if (item !== undefined) seeded.push(item)
  }
  for (const item of added) {
    seeded.push(item)
  }

  return seeded.sort(compare)
}
