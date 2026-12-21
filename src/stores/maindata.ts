import { acceptHMRUpdate, defineStore, storeToRefs } from 'pinia'
import { ref, shallowRef, watch } from 'vue'
import { useAppStore } from './app'
import { useCategoryStore } from './categories'
import { useDashboardStore } from './dashboard'
import { useNavbarStore } from './navbar'
import { useTagStore } from './tags'
import { useTorrentStore } from './torrents'
import { useTrackerStore } from './trackers'
import { useVueTorrentStore } from './vuetorrent'
import { useTimer } from '@/composables'
import qbit from '@/services/qbit'
import type { ServerState } from '@/types/qbit/models'
import { isFullUpdate } from '@/types/qbit/responses'
import type { ShareLimitAction, ShareLimitsMode } from '@/types/vuetorrent'

export const useMaindataStore = defineStore('maindata', () => {
  const rid = ref<number>()
  const serverState = shallowRef<Partial<ServerState>>()

  const appStore = useAppStore()
  const categoryStore = useCategoryStore()
  const dashboardStore = useDashboardStore()
  const navbarStore = useNavbarStore()
  const tagStore = useTagStore()
  const torrentStore = useTorrentStore()
  const { processedTorrents } = storeToRefs(torrentStore)
  const trackerStore = useTrackerStore()
  const vueTorrentStore = useVueTorrentStore()
  const { refreshInterval } = storeToRefs(vueTorrentStore)

  const { perform: syncMaindata, resume: startMaindataSync, pause: stopMaindataSync } = useTimer(updateMaindata, refreshInterval, { immediate: false, immediateCallback: true })

  function syncFromMaindata(fullUpdate: boolean, obj?: Partial<ServerState>) {
    if (fullUpdate) {
      serverState.value = obj
    } else if (obj) {
      serverState.value = { ...serverState.value, ...obj }
    }

    categoryStore.serverUseSubcategories = serverState.value?.use_subcategories

    navbarStore.pushTimeData()
    navbarStore.pushDownloadData(serverState.value?.dl_info_speed ?? 0)
    navbarStore.pushUploadData(serverState.value?.up_info_speed ?? 0)
  }

  async function updateMaindata() {
    try {
      const response = await qbit.getMaindata(rid.value)
      rid.value = response.rid

      if (isFullUpdate(response)) {
        syncFromMaindata(true, response.server_state)
        categoryStore.syncFromMaindata(true, Object.entries(response.categories ?? {}))
        tagStore.syncFromMaindata(true, response.tags ?? [])
        torrentStore.syncFromMaindata(true, Object.entries(response.torrents ?? {}))
        trackerStore.syncFromMaindata(true, Object.entries(response.trackers ?? {}))
        return
      }

      syncFromMaindata(false, response.server_state)
      categoryStore.syncFromMaindata(false, Object.entries(response.categories ?? {}), response.categories_removed)
      tagStore.syncFromMaindata(false, response.tags ?? [], response.tags_removed)
      torrentStore.syncFromMaindata(false, Object.entries(response.torrents ?? {}), response.torrents_removed)
      trackerStore.syncFromMaindata(false, Object.entries(response.trackers ?? {}), response.trackers_removed)

      // filter out deleted torrents from selection
      if (response.torrents_removed?.length && dashboardStore.selectedTorrents.length > 0) {
        const removed = new Set(response.torrents_removed)
        dashboardStore.selectedTorrents = dashboardStore.selectedTorrents.filter(hash => !removed.has(hash))
      }
    } catch (error: any) {
      if (error?.response?.status === 403) {
        console.error('No longer authenticated, logging out...')
        await appStore.setAuthStatus(false)
        await vueTorrentStore.redirectToLogin()
      } else {
        console.error(error)
      }
    }
  }

  // filter out selected torrents outside of filters
  watch(processedTorrents, torrents => {
    const selected = dashboardStore.selectedTorrents
    if (selected.length === 0) return

    const visibleHashes = new Set(torrents.map(torrent => torrent.hash))
    if (selected.every(hash => visibleHashes.has(hash))) return

    dashboardStore.selectedTorrents = selected.filter(hash => visibleHashes.has(hash))
  })

  async function syncTorrentPeers(hash: string, rid?: number) {
    return await qbit.syncTorrentPeers(hash, rid)
  }

  async function addTorrentPeers(hash: string, peers: string[]) {
    await qbit.addTorrentPeers([hash], peers)
  }

  async function banPeers(peers: string[]) {
    await qbit.banPeers(peers)
  }

  async function setDownloadLimit(limit: number, hashes: string[]) {
    return await qbit.setDownloadLimit(hashes, limit)
  }

  async function setUploadLimit(limit: number, hashes: string[]) {
    return await qbit.setUploadLimit(hashes, limit)
  }

  async function setShareLimit(
    hashes: string[],
    ratioLimit: number,
    seedingTimeLimit: number,
    inactiveSeedingTimeLimit: number,
    shareLimitAction: ShareLimitAction,
    shareLimitsMode: ShareLimitsMode
  ) {
    return await qbit.setShareLimit(hashes, ratioLimit, seedingTimeLimit, inactiveSeedingTimeLimit, shareLimitAction, shareLimitsMode)
  }

  return {
    rid,
    serverState,
    syncTorrentPeers,
    addTorrentPeers,
    banPeers,
    setDownloadLimit,
    setUploadLimit,
    setShareLimit,
    syncMaindata,
    startMaindataSync,
    stopMaindataSync,
    $reset: () => {
      stopMaindataSync()
      rid.value = undefined
      serverState.value = {}
    },
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useMaindataStore, import.meta.hot))
}
