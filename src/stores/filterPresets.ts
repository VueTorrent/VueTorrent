import { acceptHMRUpdate, defineStore, storeToRefs } from 'pinia'
import { v4 as uuidv4 } from 'uuid'
import { computed, ref } from 'vue'
import { useTorrentStore } from './torrents'
import { migrateLegacyFilterPresets, migrateShareLimitSortKeys, parsePersistedObject } from '@/helpers'
import { FilterPreset } from '@/types/vuetorrent'

type FilterPresetValues = Omit<FilterPreset, 'id' | 'name'>

function sameItems<T>(a: T[], b: T[]) {
  return a.length === b.length && a.every(v => b.includes(v)) && b.every(v => a.includes(v))
}

function sameSort(a: NonNullable<FilterPreset['sortCriterias']>, b: NonNullable<FilterPreset['sortCriterias']>) {
  return a.length === b.length && a.every((c, i) => c.value === b[i].value && c.reverse === b[i].reverse)
}

/** How many of the status, category, tag and tracker filters are set. The filter type combines these with each other, so it only matters for two or more. */
function countCombinedFilters(f: FilterPresetValues) {
  return [
    f.statusFilter.length,
    f.categoryFilterInclude.length + f.categoryFilterExclude.length,
    f.tagFilterInclude.length + f.tagFilterExclude.length,
    f.trackerFilterInclude.length + f.trackerFilterExclude.length,
  ].filter(count => count > 0).length
}

function hasFilters(f: FilterPresetValues) {
  return (
    f.textFilter.length > 0 ||
    f.statusFilter.length > 0 ||
    f.categoryFilterInclude.length + f.categoryFilterExclude.length > 0 ||
    f.tagFilterInclude.length + f.tagFilterExclude.length > 0 ||
    f.trackerFilterInclude.length + f.trackerFilterExclude.length > 0
  )
}

export const useFilterPresetStore = defineStore(
  'filterPresets',
  () => {
    const {
      filterType,
      isTextFilterActive,
      textFilter,
      isStatusFilterActive,
      statusFilter,
      isCategoryFilterActive,
      categoryFilterInclude,
      categoryFilterExclude,
      isTagFilterActive,
      tagFilterInclude,
      tagFilterExclude,
      tagFilterType,
      isTrackerFilterActive,
      trackerFilterInclude,
      trackerFilterExclude,
      trackerFilterType,
      sortCriterias,
    } = storeToRefs(useTorrentStore())

    const filterPresets = ref<FilterPreset[]>([])
    const lastAppliedPresetId = ref<string | null>(null)

    const effectiveFilters = computed<FilterPresetValues>(() => ({
      filterType: filterType.value,
      textFilter: isTextFilterActive.value ? textFilter.value : '',
      statusFilter: isStatusFilterActive.value ? [...statusFilter.value] : [],
      categoryFilterInclude: isCategoryFilterActive.value ? [...categoryFilterInclude.value] : [],
      categoryFilterExclude: isCategoryFilterActive.value ? [...categoryFilterExclude.value] : [],
      tagFilterInclude: isTagFilterActive.value ? [...tagFilterInclude.value] : [],
      tagFilterExclude: isTagFilterActive.value ? [...tagFilterExclude.value] : [],
      tagFilterType: tagFilterType.value,
      trackerFilterInclude: isTrackerFilterActive.value ? [...trackerFilterInclude.value] : [],
      trackerFilterExclude: isTrackerFilterActive.value ? [...trackerFilterExclude.value] : [],
      trackerFilterType: trackerFilterType.value,
    }))

    const hasAnyFilter = computed(() => hasFilters(effectiveFilters.value))

    function presetMatchesCurrentFilters(preset: FilterPreset) {
      const f = effectiveFilters.value
      return (
        preset.textFilter === f.textFilter &&
        sameItems(preset.statusFilter, f.statusFilter) &&
        sameItems(preset.categoryFilterInclude, f.categoryFilterInclude) &&
        sameItems(preset.categoryFilterExclude, f.categoryFilterExclude) &&
        sameItems(preset.tagFilterInclude, f.tagFilterInclude) &&
        sameItems(preset.tagFilterExclude, f.tagFilterExclude) &&
        sameItems(preset.trackerFilterInclude, f.trackerFilterInclude) &&
        sameItems(preset.trackerFilterExclude, f.trackerFilterExclude) &&
        (countCombinedFilters(preset) < 2 || preset.filterType === f.filterType) &&
        (preset.tagFilterInclude.length + preset.tagFilterExclude.length === 0 || preset.tagFilterType === f.tagFilterType) &&
        (preset.trackerFilterInclude.length + preset.trackerFilterExclude.length === 0 || preset.trackerFilterType === f.trackerFilterType) &&
        (hasFilters(preset) || (!!preset.sortCriterias && sameSort(preset.sortCriterias, sortCriterias.value)))
      )
    }

    const activeFilterPresetId = computed(() => {
      const lastApplied = filterPresets.value.find(p => p.id === lastAppliedPresetId.value)
      if (lastApplied && presetMatchesCurrentFilters(lastApplied)) return lastApplied.id
      return filterPresets.value.find(presetMatchesCurrentFilters)?.id ?? null
    })

    function buildPreset(id: string, name: string, includeSort: boolean): FilterPreset {
      const preset = { id, name, ...structuredClone(effectiveFilters.value) }
      return includeSort || !hasAnyFilter.value ? { ...preset, sortCriterias: sortCriterias.value.map(c => ({ ...c })) } : preset
    }

    function saveFilterPreset(name: string, includeSort = false) {
      const preset = buildPreset(uuidv4(), name.trim(), includeSort)
      filterPresets.value = [...filterPresets.value, preset]
      return preset
    }

    function applyFilterPreset(id: string) {
      const preset = filterPresets.value.find(p => p.id === id)
      if (!preset) return

      lastAppliedPresetId.value = preset.id
      filterType.value = preset.filterType
      textFilter.value = preset.textFilter
      statusFilter.value = [...preset.statusFilter]
      categoryFilterInclude.value = [...preset.categoryFilterInclude]
      categoryFilterExclude.value = [...preset.categoryFilterExclude]
      tagFilterInclude.value = [...preset.tagFilterInclude]
      tagFilterExclude.value = [...preset.tagFilterExclude]
      tagFilterType.value = preset.tagFilterType
      trackerFilterInclude.value = [...preset.trackerFilterInclude]
      trackerFilterExclude.value = [...preset.trackerFilterExclude]
      trackerFilterType.value = preset.trackerFilterType
      if (preset.sortCriterias) sortCriterias.value = preset.sortCriterias.map(c => ({ ...c }))

      isTextFilterActive.value = true
      isStatusFilterActive.value = true
      isCategoryFilterActive.value = true
      isTagFilterActive.value = true
      isTrackerFilterActive.value = true
    }

    function clearFilters() {
      textFilter.value = ''
      statusFilter.value = []
      categoryFilterInclude.value = []
      categoryFilterExclude.value = []
      tagFilterInclude.value = []
      tagFilterExclude.value = []
      trackerFilterInclude.value = []
      trackerFilterExclude.value = []
    }

    function updateFilterPreset(id: string, includeSort = false) {
      filterPresets.value = filterPresets.value.map(p => (p.id === id ? buildPreset(p.id, p.name, includeSort) : p))
    }

    function renameFilterPreset(id: string, name: string) {
      const newName = name.trim()
      if (!newName) return
      filterPresets.value = filterPresets.value.map(p => (p.id === id ? { ...p, name: newName } : p))
    }

    function deleteFilterPreset(id: string) {
      filterPresets.value = filterPresets.value.filter(p => p.id !== id)
    }

    return {
      filterPresets,
      lastAppliedPresetId,
      hasAnyFilter,
      activeFilterPresetId,
      saveFilterPreset,
      applyFilterPreset,
      clearFilters,
      updateFilterPreset,
      renameFilterPreset,
      deleteFilterPreset,
      $reset: () => {
        filterPresets.value = []
        lastAppliedPresetId.value = null
      },
    }
  },
  {
    persist: [
      {
        storage: localStorage,
        pick: ['filterPresets'],
        serializer: {
          serialize: state => JSON.stringify(state),
          deserialize: value => migrateShareLimitSortKeys(migrateLegacyFilterPresets(parsePersistedObject(value))),
        },
      },
    ],
  }
)

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useFilterPresetStore, import.meta.hot))
}
