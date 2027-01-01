import type { ColoredItem } from '@/stores/chipColors'

export type RightClickMenuEntryType = {
  text: string
  icon?: string
  /** The tag or category to show a colored icon for. */
  coloredItem?: ColoredItem
  /** Shows a button to pin the entry. */
  pin?: { pinned: boolean; toggle: () => void }
  /** Listed in their own section above the children. */
  pinnedChildren?: RightClickMenuEntryType[]
  hidden?: boolean
  disabled?: boolean
  disabledText?: string
  disabledIcon?: string
  action?: () => void
  children?: RightClickMenuEntryType[]
  slots?: {
    top?: RightClickMenuEntryType[]
    bottom?: RightClickMenuEntryType[]
  }
}
