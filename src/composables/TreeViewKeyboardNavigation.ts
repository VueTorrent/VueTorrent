import { MaybeRefOrGetter, Ref, toValue } from 'vue'
import type { TreeRow } from '@/types/vuetorrent'

export type TreeViewKeyboardNavigationResult = { handled: false } | { handled: true; cursor: number; moved: boolean }

export interface UseTreeViewKeyboardNavigationOptions<T> {
  /** Expand the row. Called for ArrowRight. */
  expand: (row: TreeRow<T>, e: KeyboardEvent) => void
  /** Collapse the row, or its parent. Called for ArrowLeft. The rows are re-read afterwards. */
  collapse: (row: TreeRow<T>, e: KeyboardEvent) => void
  /** Called for Space. */
  activate: () => void
  /** Called with the new cursor key after Up, Down, PageUp and PageDown moved it. */
  onNavigate?: (key: string) => void
}

const PAGE_SIZE = 5

enum KeyNames {
  ArrowUp = 'ArrowUp',
  ArrowDown = 'ArrowDown',
  ArrowLeft = 'ArrowLeft',
  ArrowRight = 'ArrowRight',
  Spacebar = ' ',
  PageUp = 'PageUp',
  PageDown = 'PageDown',
}

/** Space activates these natively, so the tree must not take it over. */
function isInteractive(target: EventTarget | null) {
  return target instanceof Element && target.closest('button, a[href], input, select, textarea, [role="button"], [contenteditable="true"]') !== null
}

/** Keyboard navigation over the visible rows of a tree. `cursor` holds the key of the current row. */
export function useTreeViewKeyboardNavigation<T>(rows: MaybeRefOrGetter<TreeRow<T>[]>, cursor: Ref<string>, options: UseTreeViewKeyboardNavigationOptions<T>) {
  function findCursor() {
    return toValue(rows).findIndex(row => row.key === cursor.value)
  }

  function handle(e: KeyboardEvent): TreeViewKeyboardNavigationResult {
    const pressedKey = e.key as KeyNames
    if (!Object.values(KeyNames).includes(pressedKey) || toValue(rows).length === 0) {
      return { handled: false }
    }
    if (pressedKey === KeyNames.Spacebar && isInteractive(e.target)) {
      return { handled: false }
    }

    e.preventDefault()
    const oldCursor = findCursor()
    const currentRow = toValue(rows)[oldCursor]
    const lastIndex = toValue(rows).length - 1
    let newCursor = oldCursor

    switch (pressedKey) {
      case KeyNames.ArrowUp:
        if (oldCursor > 0) newCursor--
        break
      case KeyNames.PageUp:
        if (oldCursor > 0) newCursor = Math.max(0, oldCursor - PAGE_SIZE)
        break
      case KeyNames.ArrowDown:
        if (oldCursor < lastIndex) newCursor++
        break
      case KeyNames.PageDown:
        if (oldCursor < lastIndex) newCursor = Math.min(lastIndex, oldCursor + PAGE_SIZE)
        break
      case KeyNames.ArrowLeft:
        if (currentRow) {
          options.collapse(currentRow, e)
          newCursor = findCursor()
        }
        break
      case KeyNames.ArrowRight:
        if (currentRow?.expandable && !currentRow.expanded) options.expand(currentRow, e)
        break
      case KeyNames.Spacebar:
        options.activate()
        break
    }

    const moved = oldCursor !== newCursor && newCursor >= 0
    if (moved) {
      cursor.value = toValue(rows)[newCursor].key
      options.onNavigate?.(cursor.value)
    }

    return { handled: true, cursor: newCursor, moved }
  }

  return { handle }
}
