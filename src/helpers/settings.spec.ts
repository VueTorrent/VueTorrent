import { describe, expect, it, vi } from 'vitest'
import { applySettingsImport, exportSettings, importSettings, parseSettingsImport, SETTINGS_EXPORT_VERSION, type SettingsBackend, type SettingsStorage } from './settings'
import { DashboardDisplayMode, FilterType, TorrentState, TrackerSpecialFilter } from '@/constants/vuetorrent'
import type { BackendReadResult } from '@/services/backend'
import type { FilterPreset } from '@/types/vuetorrent'

function makePreset(overrides: Partial<FilterPreset> = {}): FilterPreset {
  return {
    id: 'preset-1',
    name: 'UL',
    filterType: FilterType.CONJUNCTIVE,
    textFilter: '',
    statusFilter: [TorrentState.UPLOADING],
    categoryFilterInclude: ['Movies'],
    categoryFilterExclude: [],
    tagFilterInclude: ['hd', null],
    tagFilterExclude: [],
    tagFilterType: FilterType.DISJUNCTIVE,
    trackerFilterInclude: ['example.com', TrackerSpecialFilter.UNTRACKED],
    trackerFilterExclude: [],
    trackerFilterType: FilterType.DISJUNCTIVE,
    sortCriterias: [{ value: 'upspeed', reverse: true }],
    ...overrides,
  }
}

function createStorage(initial: Record<string, string> = {}, options: { quota?: number } = {}): SettingsStorage & { dump: () => Record<string, string> } {
  const map = new Map<string, string>(Object.entries(initial))
  function totalChars() {
    return [...map.entries()].reduce((acc, [k, v]) => acc + k.length + v.length, 0)
  }

  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => {
      if (options.quota !== undefined) {
        const previous = map.get(key)
        const prevSize = previous !== undefined ? key.length + previous.length : 0
        const nextSize = totalChars() - prevSize + key.length + value.length
        if (nextSize > options.quota) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError')
        }
      }
      map.set(key, value)
    },
    removeItem: key => {
      map.delete(key)
    },
    dump: () => Object.fromEntries(map.entries()),
  }
}

function createBackend(
  initial: Record<string, string> = {},
  isUp = true
): SettingsBackend & {
  dump: () => Record<string, string>
  readMock: ReturnType<typeof vi.fn>
  setMock: ReturnType<typeof vi.fn>
  delMock: ReturnType<typeof vi.fn>
} {
  const map = new Map<string, string>(Object.entries(initial))
  const readMock = vi.fn((key: string): Promise<BackendReadResult> => {
    const value = map.get(key)
    return Promise.resolve(value !== undefined ? { status: 'found', value } : { status: 'missing' })
  })
  const setMock = vi.fn((key: string, value: string) => {
    map.set(key, value)
    return Promise.resolve(true)
  })
  const delMock = vi.fn((key: string) => {
    map.delete(key)
    return Promise.resolve(true)
  })

  return {
    isUp,
    read: readMock,
    set: setMock,
    del: delMock,
    dump: () => Object.fromEntries(map.entries()),
    readMock,
    setMock,
    delMock,
  }
}

describe('helpers/settings', () => {
  describe('exportSettings', () => {
    it('exports all supported stores and omits volatile/excluded keys', () => {
      const preset = makePreset()
      const storage = createStorage({
        vuetorrent_webuiSettings: JSON.stringify({
          paginationSize: 15,
          torrentSortFavourites: { type: '__special__set', value: ['upspeed', 'ratio'] },
        }),
        vuetorrent_sidebarSettings: JSON.stringify({
          sidebarWidgets: [{ name: 'CurrentSpeed', active: true }],
          filters: [{ name: 'state', active: true }],
          isDrawerRight: false,
        }),
        vuetorrent_filterPresets: JSON.stringify({
          filterPresets: [preset],
          lastAppliedPresetId: preset.id,
        }),
        vuetorrent_dashboard: JSON.stringify({
          displayMode: DashboardDisplayMode.TABLE,
          scrollPosition: 400,
        }),
        vuetorrent_torrents: JSON.stringify({
          sortCriterias: [{ value: 'upspeed', reverse: true }],
          filterType: FilterType.CONJUNCTIVE,
          tagFilterType: FilterType.DISJUNCTIVE,
          trackerFilterType: FilterType.DISJUNCTIVE,
          textFilter: 'private search',
          statusFilter: [TorrentState.DOWNLOADING],
        }),
        vuetorrent_history: JSON.stringify({
          historySize: 5,
          _history: { SAVE_PATH: ['/secret/path'] },
        }),
        vuetorrent_navbar: JSON.stringify({ isDrawerOpen: true }),
        vuetorrent_torrentDetail: JSON.stringify({ tab: 'content' }),
        vuetorrent_logs: JSON.stringify({ reverseSort: true }),
      })

      expect(exportSettings(storage)).toEqual({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_webuiSettings: {
            paginationSize: 15,
            torrentSortFavourites: { type: '__special__set', value: ['upspeed', 'ratio'] },
          },
          vuetorrent_sidebarSettings: {
            sidebarWidgets: [{ name: 'CurrentSpeed', active: true }],
            filters: [{ name: 'state', active: true }],
            isDrawerRight: false,
          },
          vuetorrent_filterPresets: {
            filterPresets: [preset],
          },
          vuetorrent_dashboard: {
            displayMode: DashboardDisplayMode.TABLE,
          },
          vuetorrent_torrents: {
            sortCriterias: [{ value: 'upspeed', reverse: true }],
            filterType: FilterType.CONJUNCTIVE,
            tagFilterType: FilterType.DISJUNCTIVE,
            trackerFilterType: FilterType.DISJUNCTIVE,
          },
          vuetorrent_history: {
            historySize: 5,
          },
        },
      })
    })

    it('returns null when no exportable settings exist', () => {
      const storage = createStorage({
        vuetorrent_navbar: JSON.stringify({ isDrawerOpen: true }),
      })
      expect(exportSettings(storage)).toBeNull()
    })

    it('exports even when webuiSettings is absent', () => {
      const storage = createStorage({
        vuetorrent_sidebarSettings: JSON.stringify({ isDrawerRight: true }),
      })
      expect(exportSettings(storage)).toEqual({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_sidebarSettings: { isDrawerRight: true },
        },
      })
    })

    it('ignores corrupt JSON and invalid field types', () => {
      const storage = createStorage({
        vuetorrent_webuiSettings: '{invalid',
        vuetorrent_sidebarSettings: JSON.stringify({ filters: null }),
        vuetorrent_dashboard: JSON.stringify({ displayMode: 'invalid' }),
        vuetorrent_torrents: JSON.stringify({ sortCriterias: null }),
        vuetorrent_filterPresets: JSON.stringify({ filterPresets: [{ id: 'a', name: 'DL' }] }),
        vuetorrent_history: JSON.stringify({ historySize: -1 }),
      })
      expect(exportSettings(storage)).toBeNull()
    })

    it('keeps empty filterPresets array and historySize of 0', () => {
      const storage = createStorage({
        vuetorrent_filterPresets: JSON.stringify({ filterPresets: [] }),
        vuetorrent_history: JSON.stringify({ historySize: 0 }),
      })
      expect(exportSettings(storage)).toEqual({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_filterPresets: { filterPresets: [] },
          vuetorrent_history: { historySize: 0 },
        },
      })
    })
  })

  describe('parseSettingsImport', () => {
    it.each(['', '{invalid', 'null', '[]', '123', '"text"', '{}', '{"version":2}', '{"version":3,"settings":{"vuetorrent_webuiSettings":{"a":1}}}'])(
      'rejects invalid payload: %s',
      payload => {
        expect(parseSettingsImport(payload)).toBeNull()
      }
    )

    it('rejects v2 envelope with no recognized settings', () => {
      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: { vuetorrent_navbar: { isDrawerOpen: true } },
      })
      expect(parseSettingsImport(payload)).toBeNull()
    })

    it('detects legacy flat format', () => {
      const payload = JSON.stringify({ paginationSize: 30, language: 'pt-BR' })
      expect(parseSettingsImport(payload)).toEqual({
        format: 'legacy',
        webuiSettings: { paginationSize: 30, language: 'pt-BR' },
      })
    })

    it('filters out unknown stores and excluded volatile fields in v2 envelope', () => {
      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_navbar: { isDrawerOpen: true },
          vuetorrent_torrents: { filterType: FilterType.DISJUNCTIVE, textFilter: 'ignored' },
          vuetorrent_history: { historySize: 4, _history: { SAVE_PATH: ['/x'] } },
        },
      })
      expect(parseSettingsImport(payload)).toEqual({
        format: 'v2',
        settings: {
          vuetorrent_torrents: { filterType: FilterType.DISJUNCTIVE },
          vuetorrent_history: { historySize: 4 },
        },
      })
    })

    it.each([
      ['sortCriterias: null', { vuetorrent_torrents: { sortCriterias: null } }],
      ['sortCriterias: []', { vuetorrent_torrents: { sortCriterias: [] } }],
      ['unknown sort key', { vuetorrent_torrents: { sortCriterias: [{ value: 'nonexistent', reverse: false }] } }],
      ['non-boolean reverse', { vuetorrent_torrents: { sortCriterias: [{ value: 'size', reverse: 'yes' }] } }],
      ['invalid filterType', { vuetorrent_torrents: { filterType: 99 } }],
      ['invalid displayMode', { vuetorrent_dashboard: { displayMode: 'invalid' } }],
      ['non-integer historySize', { vuetorrent_history: { historySize: 1.5 } }],
      ['negative historySize', { vuetorrent_history: { historySize: -1 } }],
      ['non-array filterPresets', { vuetorrent_filterPresets: { filterPresets: 'invalid' } }],
      ['incomplete filterPreset', { vuetorrent_filterPresets: { filterPresets: [{ id: 'a', name: 'DL' }] } }],
      ['invalid preset statusFilter', { vuetorrent_filterPresets: { filterPresets: [makePreset({ statusFilter: ['downloading' as unknown as TorrentState] })] } }],
      ['invalid preset sortCriterias', { vuetorrent_filterPresets: { filterPresets: [makePreset({ sortCriterias: [{ value: 'bad' as never, reverse: true }] })] } }],
      ['non-object store entry', { vuetorrent_webuiSettings: null }],
      ['webui torrentSortFavourites: null', { vuetorrent_webuiSettings: { torrentSortFavourites: null } }],
      ['webui torrentSortFavourites unknown key', { vuetorrent_webuiSettings: { torrentSortFavourites: { type: '__special__set', value: ['bad_key'] } } }],
      ['webui tagFavourites: null', { vuetorrent_webuiSettings: { tagFavourites: null } }],
      ['webui tagFavourites plain array', { vuetorrent_webuiSettings: { tagFavourites: ['a'] } }],
      ['webui categoryFavourites: null', { vuetorrent_webuiSettings: { categoryFavourites: null } }],
      ['webui categoryFavourites non-string entry', { vuetorrent_webuiSettings: { categoryFavourites: { type: '__special__set', value: [1] } } }],
      ['webui theme: null', { vuetorrent_webuiSettings: { theme: null } }],
      ['webui invalid theme mode', { vuetorrent_webuiSettings: { theme: { mode: 'neon' } } }],
      ['webui invalid paginationSize', { vuetorrent_webuiSettings: { paginationSize: 0 } }],
      ['webui invalid _tableProperties', { vuetorrent_webuiSettings: { _tableProperties: null } }],
      ['webui invalid searchPresets', { vuetorrent_webuiSettings: { searchPresets: [{ id: '1' }] } }],
      ['sidebar filters: null', { vuetorrent_sidebarSettings: { filters: null } }],
      ['sidebar invalid filter name', { vuetorrent_sidebarSettings: { filters: [{ name: 'invalid', active: true }] } }],
      ['sidebar sidebarWidgets: null', { vuetorrent_sidebarSettings: { sidebarWidgets: null } }],
      ['sidebar non-boolean isDrawerRight', { vuetorrent_sidebarSettings: { isDrawerRight: 'true' } }],
    ])('rejects malformed setting (%s)', (_label, settings) => {
      const payload = JSON.stringify({ version: SETTINGS_EXPORT_VERSION, settings })
      expect(parseSettingsImport(payload)).toBeNull()
    })

    it('migrates legacy sort keys, legacy array favourites, and legacy categoryFilter while preserving unknown full-store keys', () => {
      const { categoryFilterInclude: _inc, categoryFilterExclude: _exc, ...basePreset } = makePreset()
      const legacyPreset = {
        ...basePreset,
        categoryFilter: ['Movies', 'Series'],
        sortCriterias: [{ value: 'ratio_limit', reverse: true }],
      }

      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_webuiSettings: {
            torrentSortFavourites: ['ratio_limit', 'upspeed'],
            futureCustomFlag: 'keep-me',
          },
          vuetorrent_sidebarSettings: {
            sidebarWidgets: [{ name: 'CurrentSpeed', active: true }],
            futureSidebarFlag: 123,
          },
          vuetorrent_torrents: {
            sortCriterias: [{ value: 'seeding_time_limit', reverse: false }],
          },
          vuetorrent_filterPresets: {
            filterPresets: [legacyPreset],
          },
        },
      })

      expect(parseSettingsImport(payload)).toEqual({
        format: 'v2',
        settings: {
          vuetorrent_webuiSettings: {
            torrentSortFavourites: { type: '__special__set', value: ['max_ratio', 'upspeed'] },
            futureCustomFlag: 'keep-me',
          },
          vuetorrent_sidebarSettings: {
            sidebarWidgets: [{ name: 'CurrentSpeed', active: true }],
            futureSidebarFlag: 123,
          },
          vuetorrent_torrents: {
            sortCriterias: [{ value: 'max_seeding_time', reverse: false }],
          },
          vuetorrent_filterPresets: {
            filterPresets: [
              makePreset({
                categoryFilterInclude: ['Movies', 'Series'],
                categoryFilterExclude: [],
                sortCriterias: [{ value: 'max_ratio', reverse: true }],
              }),
            ],
          },
        },
      })
    })
  })

  describe('importSettings', () => {
    it('restores v2 settings and preserves existing volatile/history data', () => {
      const preset = makePreset({ id: 'a', name: 'DL' })
      const storage = createStorage({
        vuetorrent_torrents: JSON.stringify({ textFilter: 'keep-me', filterType: FilterType.CONJUNCTIVE }),
        vuetorrent_history: JSON.stringify({ historySize: 3, _history: { SAVE_PATH: ['/existing'] } }),
        vuetorrent_navbar: JSON.stringify({ isDrawerOpen: true }),
      })

      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_webuiSettings: {
            paginationSize: 20,
            torrentSortFavourites: { type: '__special__set', value: ['ratio'] },
          },
          vuetorrent_sidebarSettings: { isDrawerRight: true },
          vuetorrent_filterPresets: { filterPresets: [preset] },
          vuetorrent_dashboard: { displayMode: DashboardDisplayMode.GRID },
          vuetorrent_torrents: { filterType: FilterType.DISJUNCTIVE, sortCriterias: [{ value: 'size', reverse: false }], textFilter: 'overwrite-blocked' },
          vuetorrent_history: { historySize: 10, _history: { SAVE_PATH: ['/evil'] } },
          vuetorrent_navbar: { isDrawerOpen: false },
        },
      })

      expect(importSettings(payload, storage)).toBe(true)
      const dump = storage.dump()

      expect(JSON.parse(dump.vuetorrent_webuiSettings)).toEqual({
        paginationSize: 20,
        torrentSortFavourites: { type: '__special__set', value: ['ratio'] },
      })
      expect(JSON.parse(dump.vuetorrent_sidebarSettings)).toEqual({ isDrawerRight: true })
      expect(JSON.parse(dump.vuetorrent_filterPresets)).toEqual({ filterPresets: [preset] })
      expect(JSON.parse(dump.vuetorrent_dashboard)).toEqual({ displayMode: DashboardDisplayMode.GRID })
      expect(JSON.parse(dump.vuetorrent_torrents)).toEqual({
        textFilter: 'keep-me',
        filterType: FilterType.DISJUNCTIVE,
        sortCriterias: [{ value: 'size', reverse: false }],
      })
      expect(JSON.parse(dump.vuetorrent_history)).toEqual({
        historySize: 10,
        _history: { SAVE_PATH: ['/existing'] },
      })
      expect(JSON.parse(dump.vuetorrent_navbar)).toEqual({ isDrawerOpen: true })
    })

    it('restores legacy JSON only into webuiSettings without touching other stores', () => {
      const storage = createStorage({
        vuetorrent_sidebarSettings: JSON.stringify({ isDrawerRight: true }),
      })

      const payload = JSON.stringify({ paginationSize: 50 })
      expect(importSettings(payload, storage)).toBe(true)
      expect(JSON.parse(storage.dump().vuetorrent_webuiSettings)).toEqual({ paginationSize: 50 })
      expect(JSON.parse(storage.dump().vuetorrent_sidebarSettings)).toEqual({ isDrawerRight: true })
    })

    it('returns false and writes nothing on invalid JSON', () => {
      const storage = createStorage({
        vuetorrent_webuiSettings: JSON.stringify({ paginationSize: 15 }),
      })
      expect(importSettings('null', storage)).toBe(false)
      expect(JSON.parse(storage.dump().vuetorrent_webuiSettings)).toEqual({ paginationSize: 15 })
    })

    it('returns false when storage.getItem throws', () => {
      const throwingStorage: SettingsStorage = {
        getItem: () => {
          throw new DOMException('Blocked', 'SecurityError')
        },
        setItem: vi.fn(),
        removeItem: vi.fn(),
      }

      expect(importSettings(JSON.stringify({ paginationSize: 25 }), throwingStorage)).toBe(false)
    })

    it('rolls back earlier writes and removes newly added keys when a later write exceeds quota', () => {
      const storage = createStorage(
        {
          vuetorrent_webuiSettings: JSON.stringify({ paginationSize: 15 }),
        },
        { quota: 200 }
      )

      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_webuiSettings: { paginationSize: 50 },
          vuetorrent_sidebarSettings: { isDrawerRight: true },
          vuetorrent_filterPresets: {
            filterPresets: [makePreset({ name: 'x'.repeat(250) })],
          },
        },
      })

      expect(importSettings(payload, storage)).toBe(false)
      expect(storage.dump()).toEqual({
        vuetorrent_webuiSettings: JSON.stringify({ paginationSize: 15 }),
      })
    })
  })

  describe('applySettingsImport', () => {
    it('returns storage error instead of rejecting when storage.getItem throws', async () => {
      const throwingStorage: SettingsStorage = {
        getItem: () => {
          throw new DOMException('Blocked', 'SecurityError')
        },
        setItem: vi.fn(),
        removeItem: vi.fn(),
      }

      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: { vuetorrent_dashboard: { displayMode: DashboardDisplayMode.GRID } },
      })

      expect(await applySettingsImport(payload, throwingStorage)).toEqual({ ok: false, error: 'storage' })
    })

    it('skips backend calls when backend is unavailable', async () => {
      const storage = createStorage()
      const backendClient = createBackend({}, false)
      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_dashboard: { displayMode: DashboardDisplayMode.TABLE },
        },
      })

      expect(await applySettingsImport(payload, storage, backendClient)).toEqual({ ok: true })
      expect(backendClient.readMock).not.toHaveBeenCalled()
      expect(backendClient.setMock).not.toHaveBeenCalled()
      expect(JSON.parse(storage.dump().vuetorrent_dashboard)).toEqual({ displayMode: DashboardDisplayMode.TABLE })
    })

    it('synchronises only backend-synced subsets and omits uiTitleCustom, filter types, and history', async () => {
      const preset = makePreset()
      const storage = createStorage({
        vuetorrent_torrents: JSON.stringify({ textFilter: 'keep-local' }),
        vuetorrent_history: JSON.stringify({ _history: { SAVE_PATH: ['/local'] } }),
      })
      const backendClient = createBackend({
        vuetorrent_webuiSettings: JSON.stringify({ paginationSize: 15 }),
        vuetorrent_dashboard: JSON.stringify({ displayMode: DashboardDisplayMode.LIST }),
      })

      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_webuiSettings: { paginationSize: 30, uiTitleCustom: 'My Local Title' },
          vuetorrent_sidebarSettings: { isDrawerRight: true },
          vuetorrent_filterPresets: { filterPresets: [preset] },
          vuetorrent_dashboard: { displayMode: DashboardDisplayMode.TABLE },
          vuetorrent_torrents: {
            sortCriterias: [{ value: 'size', reverse: false }],
            filterType: FilterType.DISJUNCTIVE,
            tagFilterType: FilterType.CONJUNCTIVE,
          },
          vuetorrent_history: { historySize: 8 },
        },
      })

      expect(await applySettingsImport(payload, storage, backendClient)).toEqual({ ok: true })

      const remote = backendClient.dump()
      expect(JSON.parse(remote.vuetorrent_webuiSettings)).toEqual({ paginationSize: 30 })
      expect(JSON.parse(remote.vuetorrent_sidebarSettings)).toEqual({ isDrawerRight: true })
      expect(JSON.parse(remote.vuetorrent_filterPresets)).toEqual({ filterPresets: [preset] })
      expect(JSON.parse(remote.vuetorrent_dashboard)).toEqual({ displayMode: DashboardDisplayMode.TABLE })
      expect(JSON.parse(remote.vuetorrent_torrents)).toEqual({ sortCriterias: [{ value: 'size', reverse: false }] })
      expect(remote.vuetorrent_history).toBeUndefined()

      expect(JSON.parse(storage.dump().vuetorrent_webuiSettings)).toEqual({ paginationSize: 30, uiTitleCustom: 'My Local Title' })
      expect(JSON.parse(storage.dump().vuetorrent_history)).toEqual({ historySize: 8, _history: { SAVE_PATH: ['/local'] } })
    })

    it('synchronises legacy webuiSettings to backend without uiTitleCustom', async () => {
      const storage = createStorage()
      const backendClient = createBackend()
      const payload = JSON.stringify({ paginationSize: 40, uiTitleCustom: 'Local Only' })

      expect(await applySettingsImport(payload, storage, backendClient)).toEqual({ ok: true })
      expect(JSON.parse(backendClient.dump().vuetorrent_webuiSettings)).toEqual({ paginationSize: 40 })
    })

    it('aborts without mutating or deleting remote keys when a backend read fails', async () => {
      const storage = createStorage({
        vuetorrent_webuiSettings: JSON.stringify({ paginationSize: 15 }),
      })
      const setSpy = vi.fn(() => Promise.resolve(true))
      const delSpy = vi.fn(() => Promise.resolve(true))
      const failingReadBackend: SettingsBackend = {
        isUp: true,
        read: () => Promise.resolve({ status: 'error' }),
        set: setSpy,
        del: delSpy,
      }

      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_webuiSettings: { paginationSize: 50 },
          vuetorrent_dashboard: { displayMode: DashboardDisplayMode.GRID },
        },
      })

      expect(await applySettingsImport(payload, storage, failingReadBackend)).toEqual({ ok: false, error: 'backend' })
      expect(setSpy).not.toHaveBeenCalled()
      expect(delSpy).not.toHaveBeenCalled()
      expect(storage.dump()).toEqual({
        vuetorrent_webuiSettings: JSON.stringify({ paginationSize: 15 }),
      })
    })

    it('rolls back localStorage and earlier backend writes (restoring existing keys and deleting newly created ones) when a later write fails', async () => {
      const storage = createStorage({
        vuetorrent_webuiSettings: JSON.stringify({ paginationSize: 15 }),
      })
      const remoteMap = new Map<string, string>([['vuetorrent_webuiSettings', JSON.stringify({ paginationSize: 15 })]])
      let writeCount = 0
      const failingBackend: SettingsBackend = {
        isUp: true,
        read: key => {
          const val = remoteMap.get(key)
          return Promise.resolve(val !== undefined ? { status: 'found', value: val } : { status: 'missing' })
        },
        set: (key, value) => {
          writeCount++
          remoteMap.set(key, value)
          if (writeCount === 3) return Promise.resolve(false)
          return Promise.resolve(true)
        },
        del: key => {
          remoteMap.delete(key)
          return Promise.resolve(true)
        },
      }

      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_webuiSettings: { paginationSize: 50 },
          vuetorrent_dashboard: { displayMode: DashboardDisplayMode.GRID },
          vuetorrent_sidebarSettings: { isDrawerRight: true },
        },
      })

      expect(await applySettingsImport(payload, storage, failingBackend)).toEqual({ ok: false, error: 'backend' })
      expect(storage.dump()).toEqual({
        vuetorrent_webuiSettings: JSON.stringify({ paginationSize: 15 }),
      })
      expect(Object.fromEntries(remoteMap.entries())).toEqual({
        vuetorrent_webuiSettings: JSON.stringify({ paginationSize: 15 }),
      })
    })
  })
})
