/** @returns `previous` when it holds exactly the same items in the same order as `next`, so that consumers don't see a change */
export function reuseIfSame<T>(previous: readonly T[] | undefined, next: T[]): T[] {
  if (previous && previous.length === next.length && previous.every((item, i) => item === next[i])) {
    return previous as T[]
  }
  return next
}

/** @returns `previous` when it has exactly the same entries as `next`, so that consumers don't re-render for nothing */
export function reuseIfSameMap<K, V>(previous: ReadonlyMap<K, V> | undefined, next: Map<K, V>): ReadonlyMap<K, V> {
  if (!previous || previous.size !== next.size) return next

  for (const [key, value] of next) {
    if (!previous.has(key) || previous.get(key) !== value) return next
  }
  return previous
}

/** @returns `previous` when it has exactly the same entries as `next`, so that consumers (e.g. count badges) don't re-render for nothing */
export function reuseIfSameRecord<T extends Record<string, unknown>>(previous: T | undefined, next: T): T {
  if (!previous) return next

  const nextKeys = Object.keys(next)
  if (nextKeys.length !== Object.keys(previous).length) return next
  for (const key of nextKeys) {
    if (!Object.prototype.hasOwnProperty.call(previous, key) || previous[key] !== next[key]) return next
  }
  return previous
}
