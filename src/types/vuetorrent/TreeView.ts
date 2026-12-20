export interface TreeRow<T> {
  node: T
  /** Unique key of the node, as returned by `getKey`. */
  key: string
  parentKey?: string
  /** 0 for roots. */
  depth: number
  expandable: boolean
  expanded: boolean
}
