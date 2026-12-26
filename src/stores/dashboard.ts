import { acceptHMRUpdate, defineStore, storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'

import { useTorrentStore } from './torrents'
import { useVueTorrentStore } from './vuetorrent'
import { useArrayPagination, useI18nUtils } from '@/composables'
import { DashboardDisplayMode } from '@/constants/vuetorrent'
import { formatData } from '@/helpers'

export const useDashboardStore = defineStore(
  'dashboard',
  () => {
    const _page = ref(1)
    const isSelectionMultiple = ref(false)
    const selectedTorrents = ref<string[]>([])
    /** O(1) membership lookups: every visible row asks whether it is selected on each render */
    const selectedTorrentSet = computed(() => new Set(selectedTorrents.value))
    const latestSelectedTorrent = ref<string>()
    const displayMode = ref(DashboardDisplayMode.LIST)
    const scrollPosition = ref(0)

    const { t } = useI18nUtils()
    const torrentStore = useTorrentStore()
    const { processedTorrents } = storeToRefs(torrentStore)
    const { paginationSize, useBinarySize } = storeToRefs(useVueTorrentStore())

    const { paginatedResults: paginatedTorrents, currentPage, pageCount } = useArrayPagination(processedTorrents, paginationSize, _page)

    const torrentCountString = computed(() => {
      if (selectedTorrents.value.length) {
        const selectedSize = selectedTorrents.value
          .map(hash => torrentStore.getTorrentByHash(hash))
          .filter(torrent => torrent !== undefined)
          .map(torrent => torrent.size)
          .reduce((partial, size) => partial + size, 0)

        return t('dashboard.selectedTorrentsCount', {
          count: selectedTorrents.value.length,
          total: processedTorrents.value.length,
          size: formatData(selectedSize, useBinarySize.value, t('units.byte_short')),
        })
      } else {
        return t('dashboard.torrentsCount', processedTorrents.value.length)
      }
    })

    function isTorrentInSelection(hash: string) {
      return selectedTorrentSet.value.has(hash)
    }

    function selectTorrent(hash: string, preserveAnchor = false) {
      if (!isTorrentInSelection(hash)) {
        selectedTorrents.value.push(hash)
      }

      if (!preserveAnchor || latestSelectedTorrent.value === undefined) {
        latestSelectedTorrent.value = hash
      }
    }

    function selectTorrents(...hashes: string[]) {
      isSelectionMultiple.value = true
      if (hashes.length === 0) return

      const alreadySelected = selectedTorrentSet.value
      const toAdd = [...new Set(hashes)].filter(hash => !alreadySelected.has(hash))
      if (toAdd.length > 0) {
        selectedTorrents.value = [...selectedTorrents.value, ...toAdd]
      }

      latestSelectedTorrent.value = hashes[hashes.length - 1]
    }

    function unselectTorrent(hash: string) {
      const index = selectedTorrents.value.indexOf(hash)
      if (index >= 0) {
        selectedTorrents.value.splice(index, 1)
      }

      // The watcher below only sees the array being replaced, not removing an item in place, so an emptied selection has to clear the anchor
      // itself. Otherwise a shift-click would select a range starting from a torrent that is no longer selected.
      if (selectedTorrents.value.length === 0) {
        latestSelectedTorrent.value = undefined
      }
    }

    function toggleSelect(hash: string) {
      if (isTorrentInSelection(hash)) {
        unselectTorrent(hash)
      } else {
        selectTorrent(hash)
      }
    }

    function spanTorrentSelection(endHash: string) {
      if (!latestSelectedTorrent.value) return

      const latestIndex = torrentStore.getTorrentIndexByHash(latestSelectedTorrent.value)
      const endIndex = torrentStore.getTorrentIndexByHash(endHash)

      const start = Math.min(endIndex, latestIndex)
      const end = Math.max(endIndex, latestIndex)
      const hashes = processedTorrents.value.slice(start, end + 1).map(t => t.hash)
      selectTorrents(...hashes)
    }

    function selectTorrentForContextMenu(hash: string, shiftKey = false) {
      if (!isSelectionMultiple.value) {
        unselectAllTorrents()
        selectTorrent(hash)
      } else if (shiftKey && selectedTorrents.value.length > 0 && latestSelectedTorrent.value && torrentStore.getTorrentIndexByHash(latestSelectedTorrent.value) !== -1) {
        spanTorrentSelection(hash)
      } else if (!isTorrentInSelection(hash)) {
        selectTorrent(hash, selectedTorrents.value.length > 0)
      }
    }

    function selectAllTorrents() {
      isSelectionMultiple.value = true
      selectedTorrents.value = processedTorrents.value.map(t => t.hash)
      latestSelectedTorrent.value = processedTorrents.value[0]?.hash
    }

    function unselectAllTorrents() {
      selectedTorrents.value = []
    }

    watch(selectedTorrents, newValue => {
      if (newValue.length === 0) {
        latestSelectedTorrent.value = undefined
      }
    })

    watch(
      () => torrentStore.processedTorrents,
      newValue => {
        const pageCount = Math.ceil(newValue.length / paginationSize.value)
        if (pageCount < _page.value) {
          _page.value = Math.max(1, pageCount)
        }
      }
    )

    return {
      paginatedTorrents,
      currentPage,
      pageCount,
      isSelectionMultiple,
      selectedTorrents,
      latestSelectedTorrent,
      displayMode,
      scrollPosition,
      torrentCountString,
      isTorrentInSelection,
      selectTorrent,
      selectTorrentForContextMenu,
      selectTorrents,
      spanTorrentSelection,
      selectAllTorrents,
      unselectAllTorrents,
      toggleSelect,
      $reset: () => {
        _page.value = 1
        isSelectionMultiple.value = false
        selectedTorrents.value = []
        latestSelectedTorrent.value = undefined
        displayMode.value = DashboardDisplayMode.LIST
        scrollPosition.value = 0
      },
    }
  },
  {
    persist: [{ storage: localStorage, pick: ['displayMode'] }],
  }
)

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useDashboardStore, import.meta.hot))
}
