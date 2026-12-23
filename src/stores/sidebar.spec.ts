import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { defaultFilters, defaultWidgets, mergeMissingWidgets, migrateBackendState, migrateLegacyState, useSidebarStore } from './sidebar'
import { SidebarWidget } from '@/types/vuetorrent'

describe('stores/sidebar mergeMissingWidgets', () => {
  test('keeps a complete persisted list untouched', () => {
    const defaults = defaultWidgets()
    const reordered: SidebarWidget[] = [
      { name: 'Filters', active: true },
      { name: 'CurrentSpeed', active: false },
      { name: 'TransferStats', active: true },
      { name: 'Ratio', active: true },
      { name: 'FreeSpace', active: false },
      { name: 'PerformanceStats', active: true },
      { name: 'ConnectionStats', active: false },
      { name: 'ExternalIp', active: true },
      { name: 'SpeedGraph', active: true },
    ]

    expect(mergeMissingWidgets([...defaults], defaults)).toEqual(defaults)
    expect(mergeMissingWidgets(reordered, defaults)).toEqual(reordered)
  })

  test('inserts a widget added after the settings were written, inheriting FreeSpace for Ratio', () => {
    const persisted: SidebarWidget[] = [
      { name: 'CurrentSpeed', active: true },
      { name: 'FreeSpace', active: false },
      { name: 'Filters', active: true },
    ]

    expect(mergeMissingWidgets(persisted, defaultWidgets())).toEqual([
      { name: 'CurrentSpeed', active: true },
      { name: 'SpeedGraph', active: true },
      { name: 'TransferStats', active: true },
      { name: 'Ratio', active: false },
      { name: 'FreeSpace', active: false },
      { name: 'PerformanceStats', active: true },
      { name: 'ConnectionStats', active: true },
      { name: 'ExternalIp', active: false },
      { name: 'Filters', active: true },
    ])
  })

  test('appends missing widgets when no later anchor exists', () => {
    const persisted: SidebarWidget[] = [{ name: 'CurrentSpeed', active: true }]

    expect(mergeMissingWidgets(persisted, defaultWidgets()).at(-1)).toEqual({ name: 'Filters', active: true })
    expect(mergeMissingWidgets(persisted, defaultWidgets())).toHaveLength(defaultWidgets().length)
  })

  test('drops names that are no longer known and repairs malformed input', () => {
    const dropped = mergeMissingWidgets([{ name: 'NotAWidget', active: true }, null, 'CurrentSpeed'], defaultWidgets())
    expect(dropped.map(widget => widget.name)).toEqual(defaultWidgets().map(widget => widget.name))
    expect(mergeMissingWidgets('garbage', defaultWidgets())).toEqual(defaultWidgets())
  })

  test('coerces corrupted active values to strict booleans', () => {
    const coerced = mergeMissingWidgets(
      [
        { name: 'CurrentSpeed', active: 'false' },
        { name: 'SpeedGraph', active: null },
        { name: 'TransferStats', active: 0 },
        { name: 'Ratio', active: true },
      ],
      defaultWidgets()
    )

    expect(coerced.find(widget => widget.name === 'CurrentSpeed')?.active).toBe(false)
    expect(coerced.find(widget => widget.name === 'SpeedGraph')?.active).toBe(false)
    expect(coerced.find(widget => widget.name === 'TransferStats')?.active).toBe(false)
    expect(coerced.find(widget => widget.name === 'Ratio')?.active).toBe(true)
  })
})

describe('stores/sidebar migrateBackendState', () => {
  test('merges missing widgets into a state restored from the backend', () => {
    const migrated = migrateBackendState({
      sidebarWidgets: [
        { name: 'CurrentSpeed', active: false },
        { name: 'Filters', active: true },
      ],
      filters: defaultFilters(),
      isDrawerRight: true,
    })

    expect(migrated.sidebarWidgets).toHaveLength(defaultWidgets().length)
    expect(migrated.sidebarWidgets.filter((widget: SidebarWidget) => widget.name === 'Ratio' || widget.name === 'ConnectionStats')).toEqual([
      { name: 'Ratio', active: true },
      { name: 'ConnectionStats', active: true },
    ])
    expect(migrated.isDrawerRight).toBe(true)
    expect(migrated.filters).toEqual(defaultFilters())
  })

  test('handles empty restore data', () => {
    expect(migrateBackendState(null)).toEqual({})
    expect(migrateBackendState(undefined)).toEqual({})
    expect(migrateBackendState({})).toEqual({ sidebarWidgets: defaultWidgets() })
  })
})

describe('stores/sidebar migrateLegacyState', () => {
  test('maps the old vuetorrent flags onto widgets and filters', () => {
    const migrated = migrateLegacyState({
      showCurrentSpeed: true,
      showSpeedGraph: false,
      showTransferStats: true,
      showFreeSpace: false,
      showPerformanceStats: false,
      showFilterState: false,
      showFilterCategory: true,
      isDrawerRight: true,
    })!

    expect(migrated.widgets.map(widget => [widget.name, widget.active])).toEqual([
      ['CurrentSpeed', true],
      ['SpeedGraph', false],
      ['TransferStats', true],
      ['Ratio', false],
      ['FreeSpace', false],
      ['PerformanceStats', false],
      ['ConnectionStats', true],
      ['ExternalIp', false],
      ['Filters', true],
    ])
    expect(migrated.filters.map(filter => [filter.name, filter.active])).toEqual([
      ['state', false],
      ['category', true],
      ['tag', true],
      ['tracker', true],
    ])
    expect(migrated.isDrawerRight).toBe(true)
  })

  test('returns null without any legacy setting to migrate', () => {
    expect(migrateLegacyState({ someOtherSetting: true })).toBeNull()
    expect(migrateLegacyState(null)).toBeNull()
    expect(migrateLegacyState('garbage')).toBeNull()
  })
})

describe('stores/sidebar store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  test('starts with the defaults on a fresh browser', () => {
    const store = useSidebarStore()

    expect(store.sidebarWidgets).toEqual(defaultWidgets())
    expect(store.filters).toEqual(defaultFilters())
    expect(store.isDrawerRight).toBe(false)
  })

  test('applies legacy flags once when no sidebar settings exist yet', () => {
    localStorage.setItem('vuetorrent_webuiSettings', JSON.stringify({ showSpeedGraph: false, showFreeSpace: false, showFilterTag: false, isDrawerRight: true }))

    const store = useSidebarStore()
    expect(store.sidebarWidgets.find(widget => widget.name === 'SpeedGraph')?.active).toBe(false)
    expect(store.sidebarWidgets.find(widget => widget.name === 'Ratio')?.active).toBe(false)
    expect(store.filters.find(filter => filter.name === 'tag')?.active).toBe(false)
    expect(store.isDrawerRight).toBe(true)
  })

  test('ignores legacy flags when sidebar settings already exist', () => {
    localStorage.setItem('vuetorrent_webuiSettings', JSON.stringify({ showSpeedGraph: false }))
    localStorage.setItem('vuetorrent_sidebarSettings', JSON.stringify({ sidebarWidgets: defaultWidgets(), filters: defaultFilters(), isDrawerRight: false }))

    const store = useSidebarStore()
    expect(store.sidebarWidgets.find(widget => widget.name === 'SpeedGraph')?.active).toBe(true)
    expect(store.isDrawerRight).toBe(false)
  })
})

describe('stores/sidebar defaultFilters', () => {
  test('exposes the four known filters', () => {
    expect(defaultFilters().map(filter => filter.name)).toEqual(['state', 'category', 'tag', 'tracker'])
  })
})
