import { computed, MaybeRefOrGetter, reactive, shallowRef, toValue } from 'vue'
import { useFileTreeBuilder } from './FileTreeBuilder'
import { useI18nUtils } from './i18n'
import { useSearchQuery } from './SearchQuery'
import { FilePriority } from '@/constants/qbit'
import { doesCommand } from '@/helpers'
import { FileTreeSource, RightClickMenuEntryType, RightClickProperties, TreeNode } from '@/types/vuetorrent'

export type DownloadStatusFilter = 'all' | 'completed' | 'partial' | 'notDownloaded'

export function matchesDownloadStatus(file: Pick<FileTreeSource, 'progress'>, status: DownloadStatusFilter) {
  const progress = file.progress ?? 0
  switch (status) {
    case 'completed':
      return progress >= 1
    case 'partial':
      return progress > 0 && progress < 1
    case 'notDownloaded':
      return progress === 0
    default:
      return true
  }
}

export interface UseFileTreeOptions {
  onSetPriority: (ids: number[], priority: FilePriority) => void | Promise<void>
}

export function useFileTree(files: MaybeRefOrGetter<FileTreeSource[]>, options: UseFileTreeOptions) {
  const filter = shallowRef('')
  const downloadStatusFilter = shallowRef<DownloadStatusFilter>('all')
  const { results: nameFilteredFiles } = useSearchQuery(files, filter, item => item.name)
  const filteredFiles = computed(() => nameFilteredFiles.value.filter(file => matchesDownloadStatus(file, downloadStatusFilter.value)))
  const openedItems = shallowRef(new Set(['']))
  const { tree, flatTree } = useFileTreeBuilder(filteredFiles, openedItems)
  const internalSelection = shallowRef<Set<string>>(new Set())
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
      const next = new Set(internalSelection.value)
      if (!next.delete(node.fullName)) next.add(node.fullName)
      internalSelection.value = next
    } else {
      selectOnly(node.fullName)
    }
  }

  function selectOnly(key: string) {
    internalSelection.value = new Set([key])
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

    if (internalSelection.value.size <= 1) selectOnly(node.fullName)
  }

  function reset() {
    internalSelection.value = new Set()
    filter.value = ''
    downloadStatusFilter.value = 'all'
    openedItems.value = new Set([''])
    rightClickProperties.target = ''
    rightClickProperties.isVisible = false
    rightClickProperties.offset = [0, 0]
  }

  return {
    getFiles,
    filter,
    downloadStatusFilter,
    filteredFiles,
    openedItems,
    tree,
    flatTree,
    internalSelection,
    rightClickProperties,
    selectedNodes,
    selectedNode,
    selectedIds,
    setPriority,
    toggleSelection,
    invertPriority,
    select,
    selectOnly,
    collapseAll,
    expandAll,
    openContextMenu,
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
