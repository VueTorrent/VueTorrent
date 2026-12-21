import type { Category } from '@/types/qbit/models'

export default interface CategoryNode extends Category {
  /** Name relative to the parent node. Equals `name` for roots. */
  shortName: string
  /** Name of the nearest existing ancestor category. */
  parent?: string
  /** Torrents assigned directly to this category. */
  ownCount: number
  /** Torrents in this category and, when subcategories are enabled, in all its descendants. */
  totalCount: number
  /** Subcategories. */
  children: CategoryNode[]
}
