import type { ColoredItem } from '@/stores/chipColors'

export type RightClickMenuEntryType = {
  text: string
  icon?: string
  /** The tag or category to show a colored icon for. */
  coloredItem?: ColoredItem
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
