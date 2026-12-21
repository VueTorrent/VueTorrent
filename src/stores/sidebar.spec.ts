import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { defaultFilters, defaultWidgets, mergeMissingWidgets, migrateLegacyState, useSidebarStore } from './sidebar'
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
    localStorage.setItem('webuiSettings', JSON.stringify({ showSpeedGraph: false, showFreeSpace: false, showFilterTag: false, isDrawerRight: true }))

    const store = useSidebarStore()
    expect(store.sidebarWidgets.find(widget => widget.name === 'SpeedGraph')?.active).toBe(false)
    expect(store.sidebarWidgets.find(widget => widget.name === 'Ratio')?.active).toBe(false)
    expect(store.filters.find(filter => filter.name === 'tag')?.active).toBe(false)
    expect(store.isDrawerRight).toBe(true)
  })

  test('ignores legacy flags when sidebar settings already exist', () => {
    localStorage.setItem('webuiSettings', JSON.stringify({ showSpeedGraph: false }))
    localStorage.setItem('sidebarSettings', JSON.stringify({ sidebarWidgets: defaultWidgets(), filters: defaultFilters(), isDrawerRight: false }))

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
