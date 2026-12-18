import { computed, MaybeRefOrGetter, reactive, shallowRef, toValue, triggerRef } from 'vue'
import { useI18nUtils } from './i18n'
import { useSearchQuery } from './SearchQuery'
import { useTreeBuilder } from './TreeBuilder'
import { FilePriority } from '@/constants/qbit'
import { doesCommand, nearestDirectory, stripTrailingSeparator } from '@/helpers'
import { FileTreeSource, RightClickMenuEntryType, RightClickProperties, TreeNode } from '@/types/vuetorrent'

export interface UseFileTreeOptions {
  onSetPriority: (ids: number[], priority: FilePriority) => void | Promise<void>
}

export type FileTreeKeyboardResult = { handled: false } | { handled: true; cursor: number; moved: boolean }

function parentPath(fullName: string) {
  return stripTrailingSeparator(nearestDirectory(fullName))
}

export function useFileTree(files: MaybeRefOrGetter<FileTreeSource[]>, options: UseFileTreeOptions) {
  const filter = shallowRef('')
  const { results: filteredFiles } = useSearchQuery(files, filter, item => item.name)
  const openedItems = shallowRef(new Set(['']))
  const { tree, flatTree } = useTreeBuilder(filteredFiles, openedItems)
  const internalSelection = shallowRef<Set<string>>(new Set())
  const lastSelected = shallowRef('')
  const rightClickProperties = reactive<RightClickProperties>({
    target: '',
    isVisible: false,
    offset: [0, 0],
  })

  const selectedNodes = computed<TreeNode[]>(() => (internalSelection.value.size === 0 ? [] : flatTree.value.filter(node => internalSelection.value.has(node.fullName))))
  const selectedNode = computed<TreeNode | null>(() => (selectedNodes.value.length > 0 ? selectedNodes.value[0] : null))
  const selectedIds = computed<number[]>(() =>
    selectedNodes.value
      .map(node => node.childrenIds)
      .flat()
      .filter((v, i, a) => a.indexOf(v) === i)
  )

  function getFiles() {
    return toValue(files)
  }

  async function setPriority(ids: number[], priority: FilePriority) {
    await options.onSetPriority(ids, priority)
  }

  async function toggleSelection(...nodes: TreeNode[]) {
    const wanted = nodes.some(node => node.wanted)
    const ids = nodes.flatMap(node => node.childrenIds)

    await setPriority(ids, wanted ? FilePriority.DO_NOT_DOWNLOAD : FilePriority.NORMAL)
  }

  async function invertPriority() {
    const ids = new Set(selectedNodes.value.flatMap(node => node.childrenIds))
    const selectedFiles = toValue(files).filter(file => ids.has(file.index))

    const wantedIds = selectedFiles.filter(file => file.priority !== FilePriority.DO_NOT_DOWNLOAD).map(file => file.index)
    const unwantedIds = selectedFiles.filter(file => file.priority === FilePriority.DO_NOT_DOWNLOAD).map(file => file.index)

    await Promise.all([setPriority(unwantedIds, FilePriority.NORMAL), setPriority(wantedIds, FilePriority.DO_NOT_DOWNLOAD)])
  }

  function select(e: { metaKey: boolean; ctrlKey: boolean }, node: TreeNode) {
    if (doesCommand(e)) {
      if (internalSelection.value.has(node.fullName)) {
        internalSelection.value.delete(node.fullName)
      } else {
        internalSelection.value.add(node.fullName)
      }
      triggerRef(internalSelection)
    } else {
      internalSelection.value = new Set([node.fullName])
    }
    lastSelected.value = node.fullName
  }

  function openNode(e: Event, node: TreeNode) {
    e.stopPropagation()

    const dirName = node.type === 'file' ? parentPath(node.fullName) : node.fullName

    if (!openedItems.value.has(dirName)) {
      openedItems.value.add(dirName)
      triggerRef(openedItems)
    }
  }

  function closeNode(e: Event, node: TreeNode) {
    e.stopPropagation()

    const dirName = node.type === 'file' || !openedItems.value.has(node.fullName) ? parentPath(node.fullName) : node.fullName

    if (openedItems.value.has(dirName)) {
      openedItems.value.delete(dirName)
      if (internalSelection.value.has(node.fullName)) {
        internalSelection.value.delete(node.fullName)
        internalSelection.value.add(dirName)
        lastSelected.value = dirName
      }
      triggerRef(openedItems)
    }
  }

  function toggleNode(e: Event, node: TreeNode) {
    if (openedItems.value.has(node.fullName)) {
      closeNode(e, node)
    } else {
      openNode(e, node)
    }
  }

  function collapseAll() {
    openedItems.value = new Set([''])
  }

  function expandAll() {
    openedItems.value = toValue(files)
      .flatMap(file => {
        const segments = file.name.replaceAll('\\', '/').split('/')
        return segments.slice(0, -1).map((_, i) => segments.slice(0, i + 1).join('/'))
      })
      .reduce((prev, curr) => prev.add(curr), new Set(['']))
  }

  function openContextMenu(e: MouseEvent, node: TreeNode) {
    Object.assign(rightClickProperties, {
      target: node.fullName,
      isVisible: true,
      offset: [e.pageX, e.pageY],
    })

    if (internalSelection.value.size <= 1) {
      internalSelection.value = new Set([node.fullName])
      lastSelected.value = node.fullName
    }
  }

  function handleKeyboard(e: KeyboardEvent): FileTreeKeyboardResult {
    enum KeyNames {
      ArrowUp = 'ArrowUp',
      ArrowDown = 'ArrowDown',
      ArrowLeft = 'ArrowLeft',
      ArrowRight = 'ArrowRight',
      Spacebar = ' ',
      PageUp = 'PageUp',
      PageDown = 'PageDown',
    }

    const pressedKey = e.key as KeyNames
    if (!Object.values(KeyNames).includes(pressedKey) || flatTree.value.length === 0) {
      return { handled: false }
    }

    e.preventDefault()
    const oldCursor = flatTree.value.findIndex(node => node.fullName === lastSelected.value)
    const currentNode = flatTree.value[oldCursor]
    const lastIndex = flatTree.value.length - 1
    let newCursor = oldCursor

    switch (pressedKey) {
      case KeyNames.ArrowUp:
        if (oldCursor > 0) newCursor--
        break
      case KeyNames.PageUp:
        if (oldCursor > 0) newCursor = Math.max(0, oldCursor - 5)
        break
      case KeyNames.ArrowDown:
        if (oldCursor < lastIndex) newCursor++
        break
      case KeyNames.PageDown:
        if (oldCursor < lastIndex) newCursor = Math.min(lastIndex, oldCursor + 5)
        break
      case KeyNames.ArrowLeft:
        if (currentNode) {
          closeNode(e, currentNode)
          newCursor = flatTree.value.findIndex(node => node.fullName === lastSelected.value)
        }
        break
      case KeyNames.ArrowRight:
        if (currentNode) openNode(e, currentNode)
        break
      case KeyNames.Spacebar:
        void toggleSelection(...selectedNodes.value)
        break
    }

    const moved = oldCursor !== newCursor && newCursor >= 0
    if (moved) {
      lastSelected.value = flatTree.value[newCursor].fullName
      internalSelection.value = new Set([lastSelected.value])
    }

    return { handled: true, cursor: newCursor, moved }
  }

  function reset() {
    internalSelection.value = new Set()
    lastSelected.value = ''
    filter.value = ''
    openedItems.value = new Set([''])
    rightClickProperties.target = ''
    rightClickProperties.isVisible = false
    rightClickProperties.offset = [0, 0]
  }

  return {
    getFiles,
    filter,
    filteredFiles,
    openedItems,
    tree,
    flatTree,
    internalSelection,
    lastSelected,
    rightClickProperties,
    selectedNodes,
    selectedNode,
    selectedIds,
    setPriority,
    toggleSelection,
    invertPriority,
    select,
    openNode,
    closeNode,
    toggleNode,
    collapseAll,
    expandAll,
    openContextMenu,
    handleKeyboard,
    reset,
  }
}

export type UseFileTreeReturn = ReturnType<typeof useFileTree>

export function useFileTreeMenu(tree: UseFileTreeReturn) {
  const { t } = useI18nUtils()

  const priorityEntries: [string, string, FilePriority][] = [
    ['constants.file_priority.max', 'mdi-arrow-up', FilePriority.MAXIMAL],
    ['constants.file_priority.high', 'mdi-arrow-top-right', FilePriority.HIGH],
    ['constants.file_priority.normal', 'mdi-minus', FilePriority.NORMAL],
    ['constants.file_priority.unwanted', 'mdi-cancel', FilePriority.DO_NOT_DOWNLOAD],
  ]

  return {
    priorityEntries: computed<RightClickMenuEntryType[]>(() => [
      {
        text: t('torrentDetail.content.invert_priority'),
        icon: 'mdi-checkbox-intermediate-variant',
        action: () => void tree.invertPriority(),
      },
      {
        text: t('torrentDetail.content.priority'),
        icon: 'mdi-trending-up',
        children: priorityEntries.map(([key, icon, priority]) => ({
          text: t(key),
          icon,
          action: () => void tree.setPriority(tree.selectedIds.value, priority),
        })),
      },
    ]),
    expansionEntries: computed<RightClickMenuEntryType[]>(() => [
      {
        text: 'Collapse All',
        icon: 'mdi-unfold-less-horizontal',
        action: tree.collapseAll,
      },
      {
        text: 'Expand All',
        icon: 'mdi-unfold-more-horizontal',
        action: tree.expandAll,
      },
    ]),
  }
}
