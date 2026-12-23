import { acceptHMRUpdate, defineStore } from 'pinia'
import { ref } from 'vue'
import { SidebarWidget } from '@/types/vuetorrent'

type FilterKey = 'state' | 'category' | 'tag' | 'tracker'

interface FilterItem {
  name: FilterKey
  active: boolean
}

interface SidebarState {
  widgets: SidebarWidget[]
  filters: FilterItem[]
  isDrawerRight: boolean
}

export function defaultWidgets(): SidebarWidget[] {
  return [
    { name: 'CurrentSpeed', active: true },
    { name: 'SpeedGraph', active: true },
    { name: 'TransferStats', active: true },
    { name: 'Ratio', active: true },
    { name: 'FreeSpace', active: true },
    { name: 'PerformanceStats', active: true },
    { name: 'ConnectionStats', active: true },
    { name: 'ExternalIp', active: false },
    { name: 'Filters', active: true },
  ]
}

export function defaultFilters(): FilterItem[] {
  return [
    { name: 'state', active: true },
    { name: 'category', active: true },
    { name: 'tag', active: true },
    { name: 'tracker', active: true },
  ]
}

/**
 * Persisted settings were written before some widgets existed, so they never contain them and the
 * widgets would silently never show up. Insert the missing ones where they belong in the default
 * order and drop names that no longer exist, keeping everything the user configured as-is.
 * The Ratio widget was split out of FreeSpace (#2815), so it starts consistent with its old
 * neighbour instead of blindly showing up for people who had hidden it.
 */
export function mergeMissingWidgets(persisted: unknown, defaults: SidebarWidget[]): SidebarWidget[] {
  const knownNames = new Set(defaults.map(widget => widget.name))

  function isWidget(value: unknown): value is SidebarWidget {
    return typeof value === 'object' && value !== null && typeof (value as SidebarWidget).name === 'string'
  }

  const widgets = (Array.isArray(persisted) ? persisted : [])
    .filter(isWidget)
    .filter(widget => knownNames.has(widget.name))
    .map(widget => ({ name: widget.name, active: widget.active === undefined ? true : widget.active === true }))

  defaults.forEach((missing, defaultIndex) => {
    if (widgets.some(widget => widget.name === missing.name)) return

    const active = missing.name === 'Ratio' ? (widgets.find(widget => widget.name === 'FreeSpace')?.active ?? true) : missing.active
    const widget: SidebarWidget = { name: missing.name, active }
    const anchorIndex = widgets.findIndex(candidate => defaults.findIndex(defaultWidget => defaultWidget.name === candidate.name) > defaultIndex)
    if (anchorIndex === -1) widgets.push(widget)
    else widgets.splice(anchorIndex, 0, widget)
  })

  return widgets
}

/**
 * Up to 2.21 the sidebar toggles were plain flags inside the vuetorrent store. When they moved to
 * this store (#2438) the old values were left behind, so updating the app reset everyone's layout
 * to an all-enabled sidebar. Map the old flags onto the new widget list once, the first time this
 * store is created without persisted settings of its own.
 */
export function migrateLegacyState(legacyState: unknown): SidebarState | null {
  if (typeof legacyState !== 'object' || legacyState === null) return null

  const legacy = legacyState as Record<string, unknown>
  const widgetFlags = {
    CurrentSpeed: 'showCurrentSpeed',
    SpeedGraph: 'showSpeedGraph',
    TransferStats: 'showTransferStats',
    PerformanceStats: 'showPerformanceStats',
  } as const

  const hasLegacySettings = Object.values(widgetFlags).some(flag => flag in legacy) || 'showFreeSpace' in legacy || 'isDrawerRight' in legacy
  if (!hasLegacySettings) return null

  function isActive(flag: string) {
    return typeof legacy[flag] === 'boolean' ? legacy[flag] : true
  }
  const widgets = defaultWidgets().map(widget => ({
    ...widget,
    active:
      widget.name === 'Ratio' || widget.name === 'FreeSpace'
        ? isActive('showFreeSpace')
        : widget.name in widgetFlags
          ? isActive(widgetFlags[widget.name as keyof typeof widgetFlags])
          : widget.active,
  }))
  const filters = defaultFilters().map(filter => ({
    ...filter,
    active: isActive(`showFilter${filter.name[0].toUpperCase()}${filter.name.slice(1)}`),
  }))

  return { widgets, filters, isDrawerRight: legacy.isDrawerRight === true }
}

/**
 * Widget settings restored from the backend or localStorage were written by an older version and
 * may predate some widgets, so run the same merge on both restore paths.
 */
export function migrateBackendState(state: Record<string, any> | null | undefined): Record<string, any> {
  if (typeof state !== 'object' || state === null) return {}
  return {
    ...state,
    sidebarWidgets: mergeMissingWidgets(state.sidebarWidgets, defaultWidgets()),
  }
}

function readLegacyState(): SidebarState | null {
  // Once sidebar settings exist they are the source of truth; legacy values must not override them.
  if (typeof localStorage === 'undefined' || localStorage.getItem('vuetorrent_sidebarSettings')) return null
  try {
    return migrateLegacyState(JSON.parse(localStorage.getItem('vuetorrent_webuiSettings') ?? 'null'))
  } catch {
    return null
  }
}

export const useSidebarStore = defineStore(
  'sidebar',
  () => {
    const legacyState = readLegacyState()

    const sidebarWidgets = ref<SidebarWidget[]>(legacyState?.widgets ?? defaultWidgets())
    const isDrawerRight = ref(legacyState?.isDrawerRight ?? false)

    const filters = ref<FilterItem[]>(legacyState?.filters ?? defaultFilters())

    function toggleWidget(name: string) {
      const widget = sidebarWidgets.value.find(w => w.name === name)
      if (widget) {
        widget.active = !widget.active
      }
    }

    function setAllWidgets(active: boolean) {
      sidebarWidgets.value = sidebarWidgets.value.map(widget => ({ ...widget, active }))
    }

    function toggleFilter(name: string) {
      const widget = filters.value.find(w => w.name === name)
      if (widget) {
        widget.active = !widget.active
      }
    }

    function setAllFilters(active: boolean) {
      filters.value = filters.value.map(filter => ({ ...filter, active }))
    }

    return {
      sidebarWidgets,
      toggleWidget,
      setAllWidgets,
      toggleFilter,
      setAllFilters,
      isDrawerRight,
      filters,
      $reset: () => {
        sidebarWidgets.value = defaultWidgets()
        isDrawerRight.value = false
        filters.value = defaultFilters()
      },
    }
  },
  {
    persist: [
      {
        storage: localStorage,
        key: 'sidebarSettings',
        serializer: {
          serialize: JSON.stringify,
          deserialize: value => {
            try {
              return migrateBackendState(JSON.parse(value))
            } catch {
              return {}
            }
          },
        },
      },
    ],
  }
)

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useSidebarStore, import.meta.hot))
}
