import { describe, expect, it } from 'vitest'
import { exportSettings, importSettings, parseSettingsImport, SETTINGS_EXPORT_VERSION, type SettingsStorage } from './settings'

function createStorage(initial: Record<string, string> = {}): SettingsStorage & { dump: () => Record<string, string> } {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    dump: () => Object.fromEntries(map.entries()),
  }
}

describe('helpers/settings', () => {
  describe('exportSettings', () => {
    it('exports all supported stores and omits volatile/excluded keys', () => {
      const storage = createStorage({
        vuetorrent_webuiSettings: JSON.stringify({
          paginationSize: 15,
          torrentSortFavourites: { type: '__special__set', value: ['upspeed', 'ratio'] },
        }),
        vuetorrent_sidebarSettings: JSON.stringify({
          sidebarWidgets: [{ name: 'CurrentSpeed', active: true }],
          filters: [{ name: 'State', active: true }],
          isDrawerRight: false,
        }),
        vuetorrent_filterPresets: JSON.stringify({
          filterPresets: [{ id: '1', name: 'UL' }],
          lastAppliedPresetId: '1',
        }),
        vuetorrent_dashboard: JSON.stringify({
          displayMode: 'table',
          scrollPosition: 400,
        }),
        vuetorrent_torrents: JSON.stringify({
          sortCriterias: [{ value: 'upspeed', reverse: true }],
          filterType: 0,
          tagFilterType: 1,
          trackerFilterType: 1,
          textFilter: 'private search',
          statusFilter: ['downloading'],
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
            filters: [{ name: 'State', active: true }],
            isDrawerRight: false,
          },
          vuetorrent_filterPresets: {
            filterPresets: [{ id: '1', name: 'UL' }],
          },
          vuetorrent_dashboard: {
            displayMode: 'table',
          },
          vuetorrent_torrents: {
            sortCriterias: [{ value: 'upspeed', reverse: true }],
            filterType: 0,
            tagFilterType: 1,
            trackerFilterType: 1,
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

    it('ignores corrupt JSON and invalid picked field types', () => {
      const storage = createStorage({
        vuetorrent_webuiSettings: '{invalid',
        vuetorrent_filterPresets: JSON.stringify({ filterPresets: 'not-an-array' }),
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

    it('filters out unknown keys and disallowed fields in v2 envelope', () => {
      const payload = JSON.stringify({
        version: SETTINGS_EXPORT_VERSION,
        settings: {
          vuetorrent_navbar: { isDrawerOpen: true },
          vuetorrent_torrents: { filterType: 1, textFilter: 'ignored' },
          vuetorrent_history: { historySize: 1.5, _history: { SAVE_PATH: ['/x'] } },
          vuetorrent_filterPresets: { filterPresets: 'invalid' },
        },
      })
      expect(parseSettingsImport(payload)).toEqual({
        format: 'v2',
        settings: {
          vuetorrent_torrents: { filterType: 1 },
        },
      })
    })
  })

  describe('importSettings', () => {
    it('restores v2 settings and preserves existing volatile/history data', () => {
      const storage = createStorage({
        vuetorrent_torrents: JSON.stringify({ textFilter: 'keep-me', filterType: 0 }),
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
          vuetorrent_filterPresets: { filterPresets: [{ id: 'a', name: 'DL' }] },
          vuetorrent_dashboard: { displayMode: 'grid' },
          vuetorrent_torrents: { filterType: 1, sortCriterias: [{ value: 'size', reverse: false }], textFilter: 'overwrite-blocked' },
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
      expect(JSON.parse(dump.vuetorrent_filterPresets)).toEqual({ filterPresets: [{ id: 'a', name: 'DL' }] })
      expect(JSON.parse(dump.vuetorrent_dashboard)).toEqual({ displayMode: 'grid' })
      expect(JSON.parse(dump.vuetorrent_torrents)).toEqual({
        textFilter: 'keep-me',
        filterType: 1,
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
  })
})
