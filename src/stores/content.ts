import { acceptHMRUpdate, defineStore, storeToRefs } from 'pinia'
import { computed, defineAsyncComponent, markRaw, nextTick, shallowRef, toRaw } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from './app'
import { useDialogStore } from './dialog'
import { useVueTorrentStore } from './vuetorrent'
import { useFileTree, useFileTreeMenu, useI18nUtils, useTimer } from '@/composables'
import { FilePriority } from '@/constants/qbit'
import { downloadFromUrl } from '@/helpers'
import qbit from '@/services/qbit'
import { TorrentFile } from '@/types/qbit/models'
import { isNodeFile, RightClickMenuEntryType, TreeFolder, TreeNode } from '@/types/vuetorrent'

export const useContentStore = defineStore('content', () => {
  const { t } = useI18nUtils()
  const route = useRoute()
  const appStore = useAppStore()
  const dialogStore = useDialogStore()
  const { fileContentInterval, expandContent } = storeToRefs(useVueTorrentStore())

  const hash = computed(() => route.params.hash as string)

  const isFirstRun = shallowRef(true)
  const cachedFiles = shallowRef<TorrentFile[]>([])

  const tree = markRaw(
    useFileTree(cachedFiles, {
      onSetPriority: async (ids, priority) => {
        await qbit.setTorrentFilePriority(hash.value, ids, priority)
        syncFileTree()
      },
    })
  )
  const { rightClickProperties, internalSelection, selectedNode } = tree
  const { priorityEntries, expansionEntries } = useFileTreeMenu(tree)

  const menuData = computed<RightClickMenuEntryType[]>(() => [
    {
      text: t(`torrentDetail.content.rename.${selectedNode.value?.type || 'file'}`),
      icon: 'mdi-rename',
            hidden: internalSelection.value.size > 1 || !selectedNode.value || selectedNode.value.fullName === '',
      action: () => {
        if (selectedNode.value) renameNode(selectedNode.value)
      },
    },
    {
      text: t(`torrentDetail.content.rename.bulk`),
      icon: 'mdi-rename',
      hidden: internalSelection.value.size !== 1 || (selectedNode.value?.type || 'file') === 'file',
      action: () => {
        if (selectedNode.value) bulkRename(toRaw(selectedNode.value) as TreeFolder)
      },
    },
    ...priorityEntries.value,
    ...expansionEntries.value,
    {
      text: 'Download',
      icon: 'mdi-download',
      disabled: selectedNode.value?.type !== 'file' || selectedNode.value.progress < 1 || selectedNode.value.priority === FilePriority.DO_NOT_DOWNLOAD,
      hidden: !appStore.isFeatureAvailable('5.3') || internalSelection.value.size !== 1 || selectedNode.value?.type !== 'file',
      action: downloadFile,
    },
  ])

  const timerForcedPause = shallowRef(false)
  const generation = shallowRef(0)
  const {
    perform: syncFileTree,
    clear: clearFileTreeTask,
    isActive: isTimerActive,
    pause: pauseFileTreeTimer,
    resume: resumeFileTreeTimer,
  } = useTimer(
    () => {
      const currentGeneration = generation.value
      let prom: Promise<any> = updateFileTree()
      if (isFirstRun.value) {
        prom = prom.then(() => void (currentGeneration === generation.value && expandContent.value && tree.expandAll()))
        isFirstRun.value = false
      }
      return prom
    },
    fileContentInterval,
    {
      immediate: false,
      immediateCallback: true,
    }
  )

  async function updateFileTree() {
    const currentGeneration = generation.value
    const fetchedFiles = await fetchFiles(hash.value)
    if (currentGeneration !== generation.value) return false
    cachedFiles.value = fetchedFiles
    await nextTick()
    return true
  }

  function renameNode(node: TreeNode) {
    const payload = {
      hash: hash.value,
      isFolder: node.type === 'folder',
      oldName: node.fullName,
    }
    dialogStore.createDialog(
      defineAsyncComponent(() => import('@/components/Dialogs/MoveTorrentFileDialog.vue')),
      payload,
      () => void syncFileTree()
    )
  }

  function bulkRename(node: TreeFolder) {
    const payload = { hash: hash.value, node }
    dialogStore.createDialog(
      defineAsyncComponent(() => import('@/components/Dialogs/BulkRenameFilesDialog.vue')),
      payload,
      () => void syncFileTree()
    )
  }

  async function renameTorrentFile(hash: string, oldPath: string, newPath: string) {
    await qbit.renameFile(hash, oldPath, newPath)
  }

  async function renameTorrentFolder(hash: string, oldPath: string, newPath: string) {
    await qbit.renameFolder(hash, oldPath, newPath)
  }

  async function fetchFiles(hash: string, indexes?: number[]) {
    return await qbit.getTorrentFiles(hash, indexes)
  }

  async function fetchPieceState(hash: string) {
    return await qbit.getTorrentPieceStates(hash)
  }

  function downloadFile() {
    const node = selectedNode.value
    if (!node || !isNodeFile(node)) return

    const url = qbit.getDownloadFileUrl(hash.value, node.id)
    downloadFromUrl(node.name, url)
  }

  return {
    tree,
    rightClickProperties,
    isFirstRun,
    menuData,
    cachedFiles,
    timerForcedPause,
    isTimerActive,
    syncFileTree,
    pauseFileTreeTimer,
    resumeFileTreeTimer,
    renameTorrentFile,
    renameTorrentFolder,
    fetchPieceState,
    $reset: () => {
      generation.value++
      pauseFileTreeTimer()
      clearFileTreeTask()
      tree.reset()
      cachedFiles.value = []
      isFirstRun.value = true
    },
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useContentStore, import.meta.hot))
}
