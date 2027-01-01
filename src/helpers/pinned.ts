export type PinnedSectionFlags<V> = {
  /** Only set on pinned copies. */
  sourceValue?: V
  isFirstPinned?: boolean
  isLastPinned?: boolean
}

export function sortPinnedFirst<T>(items: T[], isPinned: (item: T) => boolean): T[] {
  return [...items.filter(item => isPinned(item)), ...items.filter(item => !isPinned(item))]
}

/**
 * Lists the pinned items again above all items.
 * Vuetify lists need unique values, so each copy gets a number, which cannot match a name, and keeps the real value in `sourceValue`.
 */
export function addPinnedSection<T extends { value: unknown }>(
  items: T[],
  isPinned: (item: T) => boolean
): (Omit<T, 'value'> & PinnedSectionFlags<T['value']> & { value: T['value'] | number })[] {
  const pinned = items.filter(item => isPinned(item))
  return [...pinned.map((item, index) => ({ ...item, value: index, sourceValue: item.value, isFirstPinned: index === 0, isLastPinned: index === pinned.length - 1 })), ...items]
}

/** The value of the item holding `value`, also for a pinned copy. */
export function toSourceValue<V>(items: { value: unknown; sourceValue?: V }[], value: V | number): V {
  return items.find(item => item.value === value)?.sourceValue ?? (value as V)
}

/** Vuetify only calls filters while the user is searching, which hides the pinned section. */
export function filterOutPinnedCopies(value: string, query: string, item?: { raw?: PinnedSectionFlags<unknown> }) {
  return item?.raw?.sourceValue !== undefined ? -1 : value.toLocaleLowerCase().indexOf(query.toLocaleLowerCase())
}
