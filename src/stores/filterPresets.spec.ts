import { createTestingPinia } from '@pinia/testing'
import { createPinia, setActivePinia } from 'pinia'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { createApp } from 'vue'
import { useFilterPresetStore } from './filterPresets'
import { useTorrentStore } from './torrents'
import { useBackendSync } from '@/composables/BackendSync'
import { FilterType, TorrentState } from '@/constants/vuetorrent'
import { migrateLegacyFilterPresets } from '@/helpers'

const backendMock = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }))

vi.mock('@/services/backend', () => ({ backend: backendMock }))

beforeEach(() => {
  setActivePinia(createTestingPinia({ stubActions: false }))
})

function setupFilters(torrents: ReturnType<typeof useTorrentStore>) {
  torrents.textFilter = 'peaky'
  torrents.statusFilter = [TorrentState.UPLOADING, TorrentState.UL_STALLED]
  torrents.categoryFilterInclude = ['tv']
  torrents.categoryFilterExclude = ['tv/old']
  torrents.tagFilterInclude = ['hd']
  torrents.tagFilterExclude = ['1080p']
  torrents.tagFilterType = FilterType.CONJUNCTIVE
}

describe('stores/filterPresets', () => {
  test('saves the current sort only when asked to', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    torrents.sortCriterias = [{ value: 'name', reverse: false }]

    expect(presets.saveFilterPreset('Without sort').sortCriterias).toBeUndefined()
    expect(presets.saveFilterPreset('With sort', true).sortCriterias).toEqual([{ value: 'name', reverse: false }])
  })

  test('applies the saved sort and leaves the current sort otherwise', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    torrents.sortCriterias = [{ value: 'name', reverse: false }]
    const withSort = presets.saveFilterPreset('With sort', true)
    const withoutSort = presets.saveFilterPreset('Without sort')

    torrents.sortCriterias = [{ value: 'size', reverse: true }]
    presets.applyFilterPreset(withoutSort.id)
    expect(torrents.sortCriterias).toEqual([{ value: 'size', reverse: true }])

    presets.applyFilterPreset(withSort.id)
    expect(torrents.sortCriterias).toEqual([{ value: 'name', reverse: false }])
  })

  test('changing the sort keeps the preset active and its filters', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const preset = presets.saveFilterPreset('With sort', true)
    presets.applyFilterPreset(preset.id)

    torrents.sortCriterias = [{ value: 'size', reverse: true }]

    expect(presets.activeFilterPresetId).toBe(preset.id)
    expect(torrents.textFilter).toBe('peaky')
    expect(preset.sortCriterias).toEqual([{ value: 'added_on', reverse: true }])
  })

  test('updates the saved sort only when asked to', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const { id } = presets.saveFilterPreset('With sort', true)
    torrents.sortCriterias = [{ value: 'size', reverse: true }]

    presets.updateFilterPreset(id, true)
    expect(presets.filterPresets[0].sortCriterias).toEqual([{ value: 'size', reverse: true }])

    presets.updateFilterPreset(id)
    expect(presets.filterPresets[0].sortCriterias).toBeUndefined()
  })

  test('always saves the sort when no filter is set', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    torrents.sortCriterias = [{ value: 'eta', reverse: false }]

    expect(presets.hasAnyFilter).toBe(false)
    expect(presets.saveFilterPreset('By ETA').sortCriterias).toEqual([{ value: 'eta', reverse: false }])
  })

  test('a sort-only preset is active only with its sort and no filter', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    torrents.sortCriterias = [{ value: 'eta', reverse: false }]
    const preset = presets.saveFilterPreset('By ETA')
    expect(presets.activeFilterPresetId).toBe(preset.id)

    torrents.sortCriterias = [{ value: 'eta', reverse: true }]
    expect(presets.activeFilterPresetId).toBeNull()

    presets.applyFilterPreset(preset.id)
    expect(torrents.sortCriterias).toEqual([{ value: 'eta', reverse: false }])
    expect(presets.activeFilterPresetId).toBe(preset.id)

    torrents.textFilter = 'peaky'
    expect(presets.activeFilterPresetId).toBeNull()
  })

  test('updating a preset without any filter turns it into a sort-only preset', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const { id } = presets.saveFilterPreset('Filters only')
    presets.clearFilters()
    torrents.sortCriterias = [{ value: 'size', reverse: true }]

    presets.updateFilterPreset(id)

    expect(presets.filterPresets[0]).toMatchObject({ textFilter: '', statusFilter: [], sortCriterias: [{ value: 'size', reverse: true }] })
    expect(presets.activeFilterPresetId).toBe(id)
  })

  test('saves the current filters as a named preset', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)

    const preset = presets.saveFilterPreset('  Peaky Blinders  ')

    expect(presets.filterPresets).toHaveLength(1)
    expect(preset.name).toBe('Peaky Blinders')
    expect(preset.textFilter).toBe('peaky')
    expect(preset.statusFilter).toEqual([TorrentState.UPLOADING, TorrentState.UL_STALLED])
    expect(preset.categoryFilterInclude).toEqual(['tv'])
    expect(preset.categoryFilterExclude).toEqual(['tv/old'])
    expect(preset.tagFilterInclude).toEqual(['hd'])
    expect(preset.tagFilterExclude).toEqual(['1080p'])
    expect(preset.tagFilterType).toBe(FilterType.CONJUNCTIVE)
  })

  test('saved preset is not affected by later filter changes', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const preset = presets.saveFilterPreset('Peaky Blinders')

    torrents.statusFilter.push(TorrentState.DOWNLOADING)
    torrents.textFilter = 'other'

    expect(preset.statusFilter).toEqual([TorrentState.UPLOADING, TorrentState.UL_STALLED])
    expect(preset.textFilter).toBe('peaky')
  })

  test('detects the preset matching the current filters', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    expect(presets.activeFilterPresetId).toBeNull()

    setupFilters(torrents)
    const preset = presets.saveFilterPreset('Peaky Blinders')
    expect(presets.activeFilterPresetId).toBe(preset.id)

    torrents.statusFilter = [TorrentState.UL_STALLED, TorrentState.UPLOADING]
    expect(presets.activeFilterPresetId).toBe(preset.id)

    torrents.textFilter = 'other'
    expect(presets.activeFilterPresetId).toBeNull()
  })

  test('compares the filter type when it combines several filters of the preset', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    torrents.filterType = FilterType.CONJUNCTIVE
    torrents.tagFilterInclude = ['hd']
    torrents.trackerFilterInclude = ['example.com']
    const preset = presets.saveFilterPreset('HD on example.com')
    expect(presets.activeFilterPresetId).toBe(preset.id)

    // Tags OR trackers is another set of torrents than tags AND trackers
    torrents.filterType = FilterType.DISJUNCTIVE
    expect(presets.activeFilterPresetId).toBeNull()
  })

  test('ignores the filter type when the preset has a single filter for it to combine', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    torrents.filterType = FilterType.CONJUNCTIVE
    torrents.textFilter = 'peaky'
    torrents.statusFilter = [TorrentState.UPLOADING]
    const preset = presets.saveFilterPreset('Uploading')

    // The text filter is applied on its own: the status filter is the only one the filter type combines, so the result is the same
    torrents.filterType = FilterType.DISJUNCTIVE
    expect(presets.activeFilterPresetId).toBe(preset.id)
  })

  test('preset is not considered active when one of its filters is disabled', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    presets.saveFilterPreset('Peaky Blinders')

    torrents.isStatusFilterActive = false
    expect(presets.activeFilterPresetId).toBeNull()
  })

  test('disabled filters are not saved in a preset', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    torrents.isStatusFilterActive = false
    torrents.isTagFilterActive = false

    const preset = presets.saveFilterPreset('Without states')

    expect(preset.textFilter).toBe('peaky')
    expect(preset.categoryFilterInclude).toEqual(['tv'])
    expect(preset.categoryFilterExclude).toEqual(['tv/old'])
    expect(preset.statusFilter).toEqual([])
    expect(preset.tagFilterInclude).toEqual([])
    expect(preset.tagFilterExclude).toEqual([])
    expect(presets.activeFilterPresetId).toBe(preset.id)
  })

  test('nothing to save when all present filters are disabled', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    torrents.textFilter = 'peaky'
    torrents.isTextFilterActive = false

    expect(presets.hasAnyFilter).toBe(false)
  })

  test('applies a preset and re-enables disabled filters', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const preset = presets.saveFilterPreset('Peaky Blinders')

    presets.clearFilters()
    torrents.isTagFilterActive = false
    expect(presets.hasAnyFilter).toBe(false)

    presets.applyFilterPreset(preset.id)

    expect(torrents.textFilter).toBe('peaky')
    expect(torrents.statusFilter).toEqual([TorrentState.UPLOADING, TorrentState.UL_STALLED])
    expect(torrents.tagFilterExclude).toEqual(['1080p'])
    expect(torrents.isTagFilterActive).toBe(true)
    expect(presets.activeFilterPresetId).toBe(preset.id)
  })

  test('marks the applied preset as active when several presets share the same filters', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const first = presets.saveFilterPreset('First')
    const second = presets.saveFilterPreset('Second')

    presets.applyFilterPreset(second.id)
    expect(presets.activeFilterPresetId).toBe(second.id)

    presets.applyFilterPreset(first.id)
    expect(presets.activeFilterPresetId).toBe(first.id)
  })

  test('applying a preset does not share arrays with it', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const preset = presets.saveFilterPreset('Peaky Blinders')

    presets.applyFilterPreset(preset.id)
    torrents.categoryFilterInclude.push('movies')
    torrents.categoryFilterExclude.push('movies/old')

    expect(presets.filterPresets[0].categoryFilterInclude).toEqual(['tv'])
    expect(presets.filterPresets[0].categoryFilterExclude).toEqual(['tv/old'])
  })

  test('applies and matches the category include and exclude lists', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const preset = presets.saveFilterPreset('Categories')

    presets.clearFilters()
    expect(torrents.categoryFilterInclude).toEqual([])
    expect(torrents.categoryFilterExclude).toEqual([])
    expect(presets.activeFilterPresetId).toBeNull()

    presets.applyFilterPreset(preset.id)
    expect(torrents.categoryFilterInclude).toEqual(['tv'])
    expect(torrents.categoryFilterExclude).toEqual(['tv/old'])
    expect(presets.activeFilterPresetId).toBe(preset.id)

    torrents.categoryFilterExclude = []
    expect(presets.activeFilterPresetId).toBeNull()
  })

  test('a category exclude alone counts as a filter and is saved without its disabled state', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    torrents.categoryFilterExclude = ['tv/old']
    expect(presets.hasAnyFilter).toBe(true)

    torrents.isCategoryFilterActive = false
    expect(presets.hasAnyFilter).toBe(false)
    expect(presets.saveFilterPreset('Disabled', true)).toMatchObject({ categoryFilterInclude: [], categoryFilterExclude: [] })
  })

  test('ignores unknown preset ids', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)

    presets.applyFilterPreset('unknown')

    expect(torrents.textFilter).toBe('peaky')
  })

  test('clears all filters', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    torrents.trackerFilterInclude = ['tracker.example.org']

    presets.clearFilters()

    expect(presets.hasAnyFilter).toBe(false)
  })

  test('updates a preset with the current filters', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const preset = presets.saveFilterPreset('Peaky Blinders')

    torrents.textFilter = 'peaky s06'
    torrents.statusFilter = [TorrentState.DOWNLOADING]
    expect(presets.activeFilterPresetId).toBeNull()

    presets.updateFilterPreset(preset.id)

    expect(presets.filterPresets[0].id).toBe(preset.id)
    expect(presets.filterPresets[0].name).toBe('Peaky Blinders')
    expect(presets.filterPresets[0].textFilter).toBe('peaky s06')
    expect(presets.filterPresets[0].statusFilter).toEqual([TorrentState.DOWNLOADING])
    expect(presets.activeFilterPresetId).toBe(preset.id)
  })

  test('renames a preset', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const preset = presets.saveFilterPreset('Peaky')

    presets.renameFilterPreset(preset.id, '  Peaky Blinders  ')

    expect(presets.filterPresets[0].name).toBe('Peaky Blinders')
    expect(presets.filterPresets[0].textFilter).toBe('peaky')
    expect(presets.activeFilterPresetId).toBe(preset.id)
  })

  test('ignores an empty name when renaming', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const preset = presets.saveFilterPreset('Peaky')

    presets.renameFilterPreset(preset.id, '   ')

    expect(presets.filterPresets[0].name).toBe('Peaky')
  })

  test('deletes a preset', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    const first = presets.saveFilterPreset('First')
    torrents.textFilter = 'other'
    const second = presets.saveFilterPreset('Second')

    presets.deleteFilterPreset(first.id)

    expect(presets.filterPresets.map(p => p.id)).toEqual([second.id])
  })

  test('keeps presets when the torrent store is reset', () => {
    const torrents = useTorrentStore()
    const presets = useFilterPresetStore()
    setupFilters(torrents)
    presets.saveFilterPreset('Peaky Blinders')

    torrents.$reset()

    expect(presets.filterPresets).toHaveLength(1)
    expect(presets.hasAnyFilter).toBe(false)
  })
})

describe('stores/filterPresets/persisted state', () => {
  beforeEach(() => {
    localStorage.clear()
    const pinia = createPinia()
    pinia.use(createPersistedState({ auto: false, key: storeKey => `vuetorrent_${storeKey}` }))
    createApp({}).use(pinia)
    setActivePinia(pinia)
  })

  const base = {
    id: 'id',
    name: 'Saved',
    filterType: FilterType.CONJUNCTIVE,
    textFilter: '',
    statusFilter: [],
    tagFilterInclude: [],
    tagFilterExclude: [],
    tagFilterType: FilterType.DISJUNCTIVE,
  }

  test('restores saved presets with category include and exclude lists', () => {
    const saved = { ...base, categoryFilterInclude: ['tv'], categoryFilterExclude: ['tv/old'] }
    localStorage.setItem('vuetorrent_filterPresets', JSON.stringify({ filterPresets: [saved] }))

    expect(useFilterPresetStore().filterPresets).toEqual([saved])
  })

  test('turns presets saved with a single category list into includes', () => {
    localStorage.setItem(
      'vuetorrent_filterPresets',
      JSON.stringify({
        filterPresets: [
          { ...base, categoryFilter: ['tv', ''] },
          { ...base, id: 'other', categoryFilter: [] },
        ],
      })
    )

    const presets = useFilterPresetStore().filterPresets

    expect(presets[0]).toMatchObject({ id: 'id', categoryFilterInclude: ['tv', ''], categoryFilterExclude: [] })
    expect(presets[1]).toMatchObject({ id: 'other', categoryFilterInclude: [], categoryFilterExclude: [] })
    expect(presets.some(p => 'categoryFilter' in p)).toBe(false)
  })

  test('starts without presets when nothing was saved', () => {
    expect(useFilterPresetStore().filterPresets).toEqual([])
  })

  test.each(['null', '[]', '"text"', '12', 'not json', '{"filterPresets":null}', '{"filterPresets":"x"}'])('starts without presets when the saved value is %j', saved => {
    localStorage.setItem('vuetorrent_filterPresets', saved)
    expect(useFilterPresetStore().filterPresets).toEqual([])
  })

  test('keeps the valid presets and drops entries that are not objects', () => {
    localStorage.setItem('vuetorrent_filterPresets', JSON.stringify({ filterPresets: [null, 'x', 3, { ...base, categoryFilter: ['tv'] }] }))

    const presets = useFilterPresetStore().filterPresets

    expect(presets).toHaveLength(1)
    expect(presets[0]).toMatchObject({ id: 'id', categoryFilterInclude: ['tv'], categoryFilterExclude: [] })
  })
})

describe('stores/filterPresets/restore from the backend', () => {
  const legacy = {
    id: 'old',
    name: 'Old preset',
    filterType: FilterType.CONJUNCTIVE,
    textFilter: '',
    statusFilter: [],
    categoryFilter: ['tv', ''],
    tagFilterInclude: [],
    tagFilterExclude: [],
    tagFilterType: FilterType.DISJUNCTIVE,
    trackerFilterInclude: [],
    trackerFilterExclude: [],
    trackerFilterType: FilterType.DISJUNCTIVE,
  }

  let sync: ReturnType<typeof useBackendSync>

  async function restore(presets: unknown[]) {
    backendMock.get.mockResolvedValue(JSON.stringify({ filterPresets: presets }))
    const store = useFilterPresetStore()
    // The same options as in App.vue.
    sync = useBackendSync(store, 'vuetorrent_filterPresets', { whitelist: ['filterPresets'], migrate: migrateLegacyFilterPresets })
    await sync.loadState()
    return store
  }

  beforeEach(() => {
    vi.clearAllMocks()
    backendMock.set.mockResolvedValue(true)
  })

  test('a preset saved before the category include and exclude lists has them after the restore', async () => {
    const store = await restore([legacy])

    expect(store.filterPresets[0]).toMatchObject({ id: 'old', categoryFilterInclude: ['tv', ''], categoryFilterExclude: [] })
    expect(store.filterPresets[0]).not.toHaveProperty('categoryFilter')
  })

  test('the restored preset can be applied', async () => {
    const store = await restore([legacy])
    const torrents = useTorrentStore()

    store.applyFilterPreset('old')

    expect(torrents.categoryFilterInclude).toEqual(['tv', ''])
    expect(torrents.categoryFilterExclude).toEqual([])
    expect(store.activeFilterPresetId).toBe('old')
  })

  test('the restored preset does not break matching when the filters are something else', async () => {
    const store = await restore([legacy])
    useTorrentStore().textFilter = 'peaky'

    expect(store.activeFilterPresetId).toBeNull()
  })

  test('presets that already have the lists, and old ones, can be restored together', async () => {
    const current = { ...legacy, id: 'new', categoryFilter: undefined, categoryFilterInclude: ['a'], categoryFilterExclude: ['a/b'] }
    const store = await restore([legacy, current])

    expect(store.filterPresets.map(p => [p.id, p.categoryFilterInclude, p.categoryFilterExclude])).toEqual([
      ['old', ['tv', ''], []],
      ['new', ['a'], ['a/b']],
    ])
  })

  test('restoring does not rewrite the record kept in the backend', async () => {
    await restore([legacy])
    await sync.saveState()

    expect(backendMock.set).not.toHaveBeenCalled()
  })
})
