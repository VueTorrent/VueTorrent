import { useArrayFilter, whenever } from '@vueuse/core'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, MaybeRefOrGetter, ref, shallowRef, toValue, triggerRef } from 'vue'
import { useAppStore } from './app'
import { useCategoryStore } from './categories'
import { useTrackerStore } from './trackers'
import { useSearchQuery, useTorrentBuilder } from '@/composables'
import { comparatorMap, FilterType, MAX_TORRENT_FILE_SIZE, TorrentState, TrackerSpecialFilter } from '@/constants/vuetorrent'
import {
  createCategoryMatcher,
  isValidCategoryName,
  migrateLegacyCategoryFilter,
  migrateShareLimitSortKeys,
  parsePersistedObject,
  reuseIfSame,
  reuseIfSameRecord,
  sortFromPrevious,
} from '@/helpers'
import qbit from '@/services/qbit'
import { RawQbitTorrent } from '@/types/qbit/models'
import { AddTorrentPayload } from '@/types/qbit/payloads'
import { Torrent as VtTorrent } from '@/types/vuetorrent'

/**
 * Validates the size of the given `.torrent` files and returns in-memory copies of them.
 * Safari can upload disk-backed Files (e.g. dropped on iOS) with an empty body, so the copies are what should be sent.
 */
async function prepareTorrentFiles(torrents: File[]): Promise<File[]> {
  const oversizedTorrent = torrents.find(torrent => torrent.size > MAX_TORRENT_FILE_SIZE)
  if (oversizedTorrent) {
    throw new Error(`"${oversizedTorrent.name}" exceeds the maximum torrent file size of ${MAX_TORRENT_FILE_SIZE} bytes`)
  }

  return Promise.all(torrents.map(async torrent => new File([await torrent.arrayBuffer()], torrent.name, { type: torrent.type })))
}

export const useTorrentStore = defineStore(
  'torrents',
  () => {
    const torrentStateNotAnnounced = [
      TorrentState.UNKNOWN,
      TorrentState.ERROR,
      TorrentState.MISSING_FILES,
      TorrentState.DL_STOPPED,
      TorrentState.UL_STOPPED,
      TorrentState.UL_QUEUED,
      TorrentState.DL_QUEUED,
      TorrentState.CHECKING_DISK,
      TorrentState.CHECKING_RESUME_DATA,
      TorrentState.MOVING,
    ]

    const appStore = useAppStore()
    const { buildFromQbit } = useTorrentBuilder()
    const trackerStore = useTrackerStore()

    const _torrents = shallowRef<Map<string, RawQbitTorrent>>(new Map())
    /**
     * Built torrents, keyed by the raw qBittorrent object they were built from.
     * `syncFromMaindata` only replaces the raw object of torrents that actually changed,
     * so unchanged torrents keep the same identity across polls and Vue can skip re-rendering their rows.
     */
    const builtTorrentCache = new WeakMap<RawQbitTorrent, VtTorrent>()
    const torrents = computed(() => {
      const result: VtTorrent[] = []
      for (const [hash, raw] of _torrents.value) {
        let built = builtTorrentCache.get(raw)
        if (!built) {
          built = buildFromQbit({ ...raw, hash })
          builtTorrentCache.set(raw, built)
        }
        result.push(built)
      }
      return result
    })

    const filterType = ref(FilterType.CONJUNCTIVE)

    const isTextFilterActive = shallowRef(true)
    const textFilter = ref('')
    whenever(
      () => textFilter.value.length === 0,
      () => (isTextFilterActive.value = true)
    )

    const isStatusFilterActive = shallowRef(true)
    const statusFilter = ref<TorrentState[]>([])
    const torrentsByStatus = computed<Record<TorrentState, number>>(previous =>
      reuseIfSameRecord(
        previous,
        torrents.value.reduce(
          (acc, torrent) => {
            if (!acc[torrent.state]) {
              acc[torrent.state] = 0
            }
            acc[torrent.state] += 1
            return acc
          },
          {} as Record<TorrentState, number>
        )
      )
    )
    whenever(
      () => statusFilter.value.length === 0,
      () => (isStatusFilterActive.value = true)
    )

    const isCategoryFilterActive = shallowRef(true)
    const categoryFilterInclude = ref(new Array<string>())
    const categoryFilterExclude = ref(new Array<string>())
    whenever(
      () => categoryFilterInclude.value.length + categoryFilterExclude.value.length === 0,
      () => (isCategoryFilterActive.value = true)
    )

    const isTagFilterActive = shallowRef(true)
    const tagFilterInclude = ref(new Array<string | null>())
    const tagFilterExclude = ref(new Array<string | null>())
    const tagFilterType = ref(FilterType.DISJUNCTIVE)
    whenever(
      () => tagFilterInclude.value.length + tagFilterExclude.value.length === 0,
      () => (isTagFilterActive.value = true)
    )

    const isTrackerFilterActive = shallowRef(true)
    const trackerFilterInclude = ref(new Array<string | TrackerSpecialFilter>())
    const trackerFilterExclude = ref(new Array<string | TrackerSpecialFilter>())
    const trackerFilterType = ref(FilterType.DISJUNCTIVE)
    const torrentsByTracker = computed<Record<string | TrackerSpecialFilter, number>>(previous =>
      reuseIfSameRecord(
        previous,
        torrents.value.reduce(
          (acc, torrent) => {
            const trackers = trackerStore.torrentHostnameTrackers.get(torrent.hash) ?? []
            if (trackers.length === 0) {
              acc[TrackerSpecialFilter.UNTRACKED] = (acc[TrackerSpecialFilter.UNTRACKED] ?? 0) + 1
              return acc
            }

            if (torrent.tracker === '' && !torrentStateNotAnnounced.includes(torrent.state)) {
              acc[TrackerSpecialFilter.NOT_WORKING] = (acc[TrackerSpecialFilter.NOT_WORKING] ?? 0) + 1
            }
            if (torrent.has_tracker_error) {
              acc[TrackerSpecialFilter.TRACKER_ERROR] = (acc[TrackerSpecialFilter.TRACKER_ERROR] ?? 0) + 1
            }
            if (torrent.has_other_announce_error) {
              acc[TrackerSpecialFilter.ANNOUNCE_ERROR] = (acc[TrackerSpecialFilter.ANNOUNCE_ERROR] ?? 0) + 1
            }
            if (torrent.has_tracker_warning) {
              acc[TrackerSpecialFilter.TRACKER_WARNING] = (acc[TrackerSpecialFilter.TRACKER_WARNING] ?? 0) + 1
            }

            trackers.forEach(tracker => {
              if (!acc[tracker]) {
                acc[tracker] = 0
              }
              acc[tracker] += 1
            })
            return acc
          },
          {} as Record<string | TrackerSpecialFilter, number>
        )
      )
    )
    whenever(
      () => trackerFilterInclude.value.length + trackerFilterExclude.value.length === 0,
      () => (isTrackerFilterActive.value = true)
    )

    const sortCriterias = ref<{ value: keyof VtTorrent; reverse: boolean }[]>([{ value: 'added_on', reverse: true }])

    function matchStatus(t: VtTorrent): boolean {
      return statusFilter.value.includes(t.state)
    }
    // Read lazily: the category store depends on this one.
    const categoryMatcher = computed(() => createCategoryMatcher(categoryFilterInclude.value, categoryFilterExclude.value, useCategoryStore().subcategoriesEnabled))
    function matchCategory(t: VtTorrent): boolean {
      return categoryMatcher.value(t.category)
    }
    function matchTag(t: VtTorrent): boolean {
      function matcher(tag: string | null) {
        if (tag === null) {
          return t.tags.length === 0
        }
        return t.tags.includes(tag)
      }

      switch (tagFilterType.value) {
        case FilterType.CONJUNCTIVE:
          return Array.from(tagFilterInclude.value).every(matcher) && Array.from(tagFilterExclude.value).every(t => !matcher(t))
        case FilterType.DISJUNCTIVE:
          // OR applies to the included tags; an excluded tag always vetoes, as in conjunctive mode
          return (tagFilterInclude.value.length === 0 || Array.from(tagFilterInclude.value).some(matcher)) && !Array.from(tagFilterExclude.value).some(matcher)
      }
    }
    function matchTracker(t: VtTorrent) {
      const torrentTrackers = trackerStore.torrentHostnameTrackers.get(t.hash) ?? []

      function matcher(tracker: string | TrackerSpecialFilter) {
        switch (tracker) {
          case TrackerSpecialFilter.UNTRACKED:
            return torrentTrackers.length === 0
          case TrackerSpecialFilter.NOT_WORKING:
            return torrentTrackers.length > 0 && t.tracker === '' && !torrentStateNotAnnounced.includes(t.state)
          case TrackerSpecialFilter.TRACKER_ERROR:
            return !!t.has_tracker_error
          case TrackerSpecialFilter.ANNOUNCE_ERROR:
            return !!t.has_other_announce_error
          case TrackerSpecialFilter.TRACKER_WARNING:
            return !!t.has_tracker_warning
          default:
            return torrentTrackers.includes(tracker)
        }
      }

      switch (trackerFilterType.value) {
        case FilterType.CONJUNCTIVE:
          return Array.from(trackerFilterInclude.value).every(matcher) && Array.from(trackerFilterExclude.value).every(t => !matcher(t))
        case FilterType.DISJUNCTIVE:
          // OR applies to the included trackers; an excluded tracker always vetoes, as in conjunctive mode
          return (trackerFilterInclude.value.length === 0 || Array.from(trackerFilterInclude.value).some(matcher)) && !Array.from(trackerFilterExclude.value).some(matcher)
      }
    }

    const torrentsWithNavbarFilters = useArrayFilter(torrents, torrent => {
      const matchResults = []

      if (statusFilter.value.length > 0 && isStatusFilterActive.value) {
        matchResults.push(matchStatus(torrent))
      }
      if (categoryFilterInclude.value.length + categoryFilterExclude.value.length > 0 && isCategoryFilterActive.value) {
        matchResults.push(matchCategory(torrent))
      }
      if (tagFilterInclude.value.length + tagFilterExclude.value.length > 0 && isTagFilterActive.value) {
        matchResults.push(matchTag(torrent))
      }
      if (trackerFilterInclude.value.length + trackerFilterExclude.value.length > 0 && isTrackerFilterActive.value) {
        matchResults.push(matchTracker(torrent))
      }

      if (matchResults.length === 0) {
        return true
      }

      switch (filterType.value) {
        case FilterType.CONJUNCTIVE:
          return matchResults.every(Boolean)
        case FilterType.DISJUNCTIVE:
          return matchResults.some(Boolean)
      }
    })

    const { results: filteredTorrents, isRegexMatch: isQueryRegexMatch } = useSearchQuery(
      torrentsWithNavbarFilters,
      () => (isTextFilterActive.value ? textFilter.value : null),
      torrent => [torrent.name, torrent.hash, torrent.download_path, torrent.savePath]
    )

    const filteredAndSortedTorrents = computed<VtTorrent[]>(previous => {
      // Resolve the comparators once: reading the (reactive) criterias inside the comparator is expensive when it runs n log n times
      const steps = sortCriterias.value.map(({ value, reverse }) => ({ compare: comparatorMap[value], isAsc: !reverse }))
      function compare(a: VtTorrent, b: VtTorrent) {
        for (const step of steps) {
          const result = step.compare(a, b, step.isAsc)
          if (result !== 0) return result
        }
        return comparatorMap.hash(a, b, true)
      }

      return reuseIfSame(
        previous,
        sortFromPrevious(filteredTorrents.value, previous ?? [], torrent => torrent.hash, compare)
      )
    })

    function syncFromMaindata(fullUpdate: boolean, entries: [string, Partial<RawQbitTorrent>][], removed?: string[]) {
      if (fullUpdate) {
        _torrents.value = new Map(entries as [string, RawQbitTorrent][])
        return
      }

      // Most polls on a quiet server carry no torrent changes: don't re-run the whole filter/sort pipeline for nothing
      if (entries.length === 0 && !removed?.length) return

      for (const [hash, qbitTorrent] of entries) {
        const torrent = _torrents.value.get(hash)
        if (torrent) {
          _torrents.value.set(hash, { ...torrent, ...qbitTorrent })
        } else {
          _torrents.value.set(hash, qbitTorrent as RawQbitTorrent)
        }
      }

      removed?.forEach(t => _torrents.value.delete(t))
      triggerRef(_torrents)
    }

    async function setTorrentCategory(hashes: string[], category: string) {
      await qbit.setCategory(hashes, category)
    }

    async function addTorrentTags(hashes: string[], tags: string[]) {
      await qbit.addTorrentTag(hashes, tags)
    }

    async function removeTorrentTags(hashes: string[], tags: string[]) {
      await qbit.removeTorrentTag(hashes, tags)
    }

    async function removeTorrentAllTags(hashes: string[]) {
      await qbit.removeTorrentAllTags(hashes)
    }

    function getTorrentByHash(hash: string) {
      return torrents.value.find(t => t.hash === hash)
    }

    function getTorrentIndexByHash(hash: string) {
      return filteredAndSortedTorrents.value.findIndex(t => t.hash === hash)
    }

    async function deleteTorrents(hashes: string[], deleteWithFiles: boolean) {
      await qbit.deleteTorrents(hashes, deleteWithFiles)
    }

    async function moveTorrents(mode: 'dl' | 'save', hashes: string[], newPath: string) {
      switch (mode) {
        case 'dl':
          return await qbit.setTorrentDownloadPath(hashes, newPath)
        case 'save':
          return await qbit.setTorrentSavePath(hashes, newPath)
      }
    }

    async function addTorrents(torrents: File[], urls: string | string[], payload?: AddTorrentPayload) {
      // qBittorrent silently drops on invalid category.
      if (!isValidCategoryName(payload?.category ?? '')) {
        throw new Error(`"${payload?.category}" is not a valid category name`)
      }

      const torrentCopies = await prepareTorrentFiles(torrents)
      const links = Array.isArray(urls) ? urls.join('\n') : urls
      return qbit.addTorrents(torrentCopies, links, payload)
    }

    async function parseMetadata(torrent: File) {
      const [torrentCopy] = await prepareTorrentFiles([torrent])
      return qbit.parseMetadata(torrentCopy)
    }

    async function reannounceTorrents(hashes: MaybeRefOrGetter<string[]>) {
      await qbit.reannounceTorrents(toValue(hashes))
    }

    async function toggleSeqDl(hashes: MaybeRefOrGetter<string[]>) {
      await qbit.toggleSequentialDownload(toValue(hashes))
    }

    async function toggleFLPiecePrio(hashes: MaybeRefOrGetter<string[]>) {
      await qbit.toggleFirstLastPiecePriority(toValue(hashes))
    }

    async function toggleAutoTmm(hashes: MaybeRefOrGetter<string[]>, enable: MaybeRefOrGetter<boolean>) {
      await qbit.setAutoTMM(toValue(hashes), toValue(enable))
    }

    async function setSuperSeeding(hashes: MaybeRefOrGetter<string[]>, enable: MaybeRefOrGetter<boolean>) {
      await qbit.setSuperSeeding(toValue(hashes), toValue(enable))
    }

    async function renameTorrent(hash: string, newName: string) {
      await qbit.setTorrentName(hash, newName)
    }

    async function resumeTorrents(hashes: MaybeRefOrGetter<string[]>) {
      if (appStore.usesQbit5) {
        await qbit.startTorrents(toValue(hashes))
      } else {
        await qbit.resumeTorrents(toValue(hashes))
      }
    }

    async function resumeAllTorrents() {
      if (appStore.usesQbit5) {
        await qbit.startAllTorrents()
      } else {
        await qbit.resumeAllTorrents()
      }
    }

    async function forceStartTorrents(hashes: MaybeRefOrGetter<string[]>) {
      await qbit.forceStartTorrents(toValue(hashes))
    }

    async function pauseTorrents(hashes: MaybeRefOrGetter<string[]>) {
      if (appStore.usesQbit5) {
        await qbit.stopTorrents(toValue(hashes))
      } else {
        await qbit.pauseTorrents(toValue(hashes))
      }
    }

    async function pauseAllTorrents() {
      if (appStore.usesQbit5) {
        await qbit.stopAllTorrents()
      } else {
        await qbit.pauseAllTorrents()
      }
    }

    async function recheckTorrents(hashes: MaybeRefOrGetter<string[]>) {
      await qbit.recheckTorrents(toValue(hashes))
    }

    async function setTorrentPriority(hashes: string[], priority: 'increasePrio' | 'decreasePrio' | 'topPrio' | 'bottomPrio') {
      await qbit.setTorrentPriority(hashes, priority)
    }

    async function exportTorrent(hash: string) {
      return await qbit.exportTorrent(hash)
    }

    return {
      torrents,
      isTextFilterActive,
      isStatusFilterActive,
      isCategoryFilterActive,
      isTagFilterActive,
      isTrackerFilterActive,
      textFilter,
      statusFilter,
      categoryFilterInclude,
      categoryFilterExclude,
      tagFilterInclude,
      tagFilterExclude,
      trackerFilterInclude,
      trackerFilterExclude,
      filterType,
      tagFilterType,
      trackerFilterType,
      torrentsByStatus,
      torrentsByTracker,
      sortCriterias,
      processedTorrents: filteredAndSortedTorrents,
      isQueryRegexMatch,
      syncFromMaindata,
      setTorrentCategory,
      addTorrentTags,
      removeTorrentTags,
      removeTorrentAllTags,
      getTorrentByHash,
      getTorrentIndexByHash,
      deleteTorrents,
      moveTorrents,
      addTorrents,
      parseMetadata,
      reannounceTorrents,
      toggleSeqDl,
      toggleFLPiecePrio,
      toggleAutoTmm,
      setSuperSeeding,
      renameTorrent,
      resumeTorrents,
      resumeAllTorrents,
      forceStartTorrents,
      pauseTorrents,
      pauseAllTorrents,
      recheckTorrents,
      setTorrentPriority,
      exportTorrent,
      $reset: () => {
        _torrents.value.clear()
        triggerRef(_torrents)
        sortCriterias.value = [{ value: 'added_on', reverse: true }]

        filterType.value = FilterType.CONJUNCTIVE

        isTextFilterActive.value = true
        textFilter.value = ''

        isStatusFilterActive.value = true
        statusFilter.value = []

        isCategoryFilterActive.value = true
        categoryFilterInclude.value = []
        categoryFilterExclude.value = []

        isTagFilterActive.value = true
        tagFilterInclude.value = []
        tagFilterExclude.value = []
        tagFilterType.value = FilterType.DISJUNCTIVE

        isTrackerFilterActive.value = true
        trackerFilterInclude.value = []
        trackerFilterExclude.value = []
        trackerFilterType.value = FilterType.DISJUNCTIVE
      },
    }
  },
  {
    persist: [
      {
        storage: localStorage,
        serializer: {
          serialize: state => JSON.stringify(state),
          deserialize: value => migrateShareLimitSortKeys(migrateLegacyCategoryFilter(parsePersistedObject(value))),
        },
      },
    ],
  }
)

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useTorrentStore, import.meta.hot))
}
