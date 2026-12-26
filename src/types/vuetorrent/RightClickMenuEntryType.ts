export type RightClickMenuEntryType = {
  text: string
  icon?: string
  /** Name of the tag to show a colored icon for. */
  tagName?: string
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
