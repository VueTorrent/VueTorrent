import { migrateLegacyCategoryFilter } from './categoryFilter'
import { parsePersistedObject } from './json'
import { migrateShareLimitSortKeys } from './sort'
import comparatorMap from '@/constants/vuetorrent/Comparators'
import { DashboardDisplayMode } from '@/constants/vuetorrent/DashboardDisplayMode'
import { FilterType } from '@/constants/vuetorrent/FilterType'
import { ThemeMode } from '@/constants/vuetorrent/ThemeMode'
import { TitleOptions } from '@/constants/vuetorrent/TitleOptions'
import { TorrentDetailTab } from '@/constants/vuetorrent/TorrentDetailTab'
import { TorrentState } from '@/constants/vuetorrent/TorrentState'
import { TrackerSpecialFilter } from '@/constants/vuetorrent/TrackerSpecialFilter'
import type { BackendReadResult } from '@/services/backend'
import type { FilterPreset } from '@/types/vuetorrent'

export const SETTINGS_EXPORT_VERSION = 2

export const SETTINGS_STORAGE_KEYS = [
  'vuetorrent_webuiSettings',
  'vuetorrent_sidebarSettings',
  'vuetorrent_filterPresets',
  'vuetorrent_dashboard',
  'vuetorrent_torrents',
  'vuetorrent_history',
] as const

export type SettingsStorageKey = (typeof SETTINGS_STORAGE_KEYS)[number]

export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface SettingsBackend {
  readonly isUp: boolean
  read: (key: string) => Promise<BackendReadResult>
  set: (key: string, value: string) => Promise<boolean>
  del: (key: string) => Promise<boolean>
}

export interface ExportedSettingsEnvelope {
  version: typeof SETTINGS_EXPORT_VERSION
  settings: Partial<Record<SettingsStorageKey, Record<string, unknown>>>
}

export type ParsedSettingsImport =
  { format: 'v2'; settings: Partial<Record<SettingsStorageKey, Record<string, unknown>>> } | { format: 'legacy'; webuiSettings: Record<string, unknown> }

export type SettingsImportResult = { ok: true } | { ok: false; error: 'invalid' | 'storage' | 'backend' }

type StoreExportConfig = { readonly mode: 'full' } | { readonly mode: 'pick'; readonly keys: readonly string[] }

const STORE_EXPORT_CONFIG: Record<SettingsStorageKey, StoreExportConfig> = {
  vuetorrent_webuiSettings: { mode: 'full' },
  vuetorrent_sidebarSettings: { mode: 'full' },
  vuetorrent_filterPresets: { mode: 'pick', keys: ['filterPresets'] },
  vuetorrent_dashboard: { mode: 'pick', keys: ['displayMode'] },
  vuetorrent_torrents: { mode: 'pick', keys: ['sortCriterias', 'filterType', 'tagFilterType', 'trackerFilterType'] },
  vuetorrent_history: { mode: 'pick', keys: ['historySize'] },
}

const VALID_DISPLAY_MODES = new Set<unknown>(Object.values(DashboardDisplayMode))
const VALID_FILTER_TYPES = new Set<unknown>(Object.values(FilterType).filter(v => typeof v === 'number'))
const VALID_TORRENT_STATES = new Set<unknown>(Object.values(TorrentState).filter(v => typeof v === 'number'))
const VALID_TRACKER_SPECIAL_FILTERS = new Set<unknown>(Object.values(TrackerSpecialFilter).filter(v => typeof v === 'number'))
const VALID_THEME_MODES = new Set<unknown>(Object.values(ThemeMode))
const VALID_TITLE_OPTIONS = new Set<unknown>(Object.values(TitleOptions).filter(v => typeof v === 'number'))
const VALID_TORRENT_DETAIL_TABS = new Set<unknown>(Object.values(TorrentDetailTab))
const VALID_SIDEBAR_FILTER_NAMES = new Set<unknown>(['state', 'category', 'tag', 'tracker'])

const WEBUI_BOOLEAN_KEYS = new Set([
  'showSpeedInTitle',
  'deleteWithFiles',
  'hideChipIfUnset',
  'enableRatioColors',
  'enableHashColors',
  'isShutdownButtonVisible',
  'useBitSpeed',
  'expandContent',
  'useBinarySize',
  'useIdForRssLinks',
  'hideColoredChip',
  'hideZeroStateEta',
  'displayGraphLimits',
  'useEmojiState',
  'fetchExternalIpInfo',
  'reduceMotion',
  'enableRawValueTooltips',
])

const WEBUI_STRING_KEYS = new Set(['language', 'uiTitleCustom', 'uiBrandPreText', 'uiBrandPostText', 'dateFormat', 'durationFormat', 'thousandSeparator', 'logoutUrl'])

const WEBUI_NULLABLE_STRING_KEYS = new Set(['uiBrandPreColor', 'uiBrandPostColor', 'searchPresetDefaultId'])

const WEBUI_PROPERTY_DATA_KEYS = new Set(['_busyProperties', '_doneProperties', '_busyGridProperties', '_doneGridProperties', '_tableProperties'])

const SEARCH_PRESET_CAPTURE_KEYS = ['sortBy', 'itemsPerPage', 'categoryAndPlugin', 'titleFilter', 'seedsFilter', 'sizeFilter'] as const

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}

function readJsonObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isPlainObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(entry => typeof entry === 'string')
}

function isNullableStringArray(value: unknown): value is (string | null)[] {
  return Array.isArray(value) && value.every(entry => typeof entry === 'string' || entry === null)
}

function isTrackerFilterArray(value: unknown): value is (string | TrackerSpecialFilter)[] {
  return Array.isArray(value) && value.every(entry => typeof entry === 'string' || VALID_TRACKER_SPECIAL_FILTERS.has(entry))
}

function isValidFilterType(value: unknown): value is FilterType {
  return VALID_FILTER_TYPES.has(value)
}

function isValidTorrentState(value: unknown): value is TorrentState {
  return VALID_TORRENT_STATES.has(value)
}

function isValidSearchSortByArray(value: unknown): boolean {
  return Array.isArray(value) && value.every(entry => isPlainObject(entry) && typeof entry.key === 'string' && (entry.order === 'asc' || entry.order === 'desc'))
}

function isValidSearchPreset(value: unknown): boolean {
  if (!isPlainObject(value)) return false
  if (typeof value.id !== 'string' || value.id.trim().length === 0) return false
  if (typeof value.name !== 'string' || value.name.trim().length === 0) return false
  if (!isPlainObject(value.capture)) return false
  for (const captureKey of SEARCH_PRESET_CAPTURE_KEYS) {
    if (typeof value.capture[captureKey] !== 'boolean') return false
  }
  if (!isValidSearchSortByArray(value.sortBy)) return false
  if (!isFiniteNumber(value.itemsPerPage)) return false
  if (typeof value.category !== 'string' || typeof value.plugin !== 'string' || typeof value.title !== 'string') return false
  if (!isFiniteNumber(value.seedsMin) || !isFiniteNumber(value.seedsMax) || !isFiniteNumber(value.sizeMin) || !isFiniteNumber(value.sizeMax)) return false
  return true
}

function isValidTableColumnWidths(value: unknown): boolean {
  if (!isPlainObject(value)) return false
  return Object.values(value).every(table => isPlainObject(table) && Object.values(table).every(width => isFiniteNumber(width) && width >= 0))
}

function isValidPropertyData(value: unknown): boolean {
  if (!isPlainObject(value)) return false
  return Object.values(value).every(entry => isPlainObject(entry) && typeof entry.active === 'boolean' && isFiniteNumber(entry.order))
}

function isValidTheme(value: unknown): boolean {
  if (!isPlainObject(value)) return false
  if (hasOwn(value, 'mode') && !VALID_THEME_MODES.has(value.mode)) return false
  if (hasOwn(value, 'light') && typeof value.light !== 'string') return false
  if (hasOwn(value, 'dark') && typeof value.dark !== 'string') return false
  return true
}

function validateTorrentSortFavourites(value: unknown): { type: '__special__set'; value: string[] } | null {
  let rawItems: unknown
  if (Array.isArray(value)) {
    rawItems = value
  } else if (isPlainObject(value) && value.type === '__special__set' && Array.isArray(value.value)) {
    rawItems = value.value
  } else {
    return null
  }

  if (!isStringArray(rawItems)) return null

  const migrated = migrateShareLimitSortKeys({ torrentSortFavourites: rawItems }).torrentSortFavourites
  if (!isStringArray(migrated)) return null
  if (!migrated.every(key => hasOwn(comparatorMap, key))) return null

  return { type: '__special__set', value: migrated }
}

function isSerializedStringSet(value: unknown): boolean {
  return isPlainObject(value) && value.type === '__special__set' && isStringArray(value.value)
}

function validateSidebarField(key: string, value: unknown): { valid: true; value: unknown } | { valid: false } {
  if (key === 'isDrawerRight') {
    return typeof value === 'boolean' ? { valid: true, value } : { valid: false }
  }

  if (key === 'sidebarWidgets') {
    if (!Array.isArray(value)) return { valid: false }
    const ok = value.every(
      entry => isPlainObject(entry) && typeof entry.name === 'string' && entry.name.trim().length > 0 && (entry.active === undefined || typeof entry.active === 'boolean')
    )
    return ok ? { valid: true, value } : { valid: false }
  }

  if (key === 'filters') {
    if (!Array.isArray(value)) return { valid: false }
    const ok = value.every(entry => isPlainObject(entry) && VALID_SIDEBAR_FILTER_NAMES.has(entry.name) && typeof entry.active === 'boolean')
    return ok ? { valid: true, value } : { valid: false }
  }

  return { valid: true, value }
}

function validateWebuiField(key: string, value: unknown): { valid: true; value: unknown } | { valid: false } {
  if (WEBUI_BOOLEAN_KEYS.has(key)) {
    return typeof value === 'boolean' ? { valid: true, value } : { valid: false }
  }

  if (WEBUI_STRING_KEYS.has(key)) {
    return typeof value === 'string' ? { valid: true, value } : { valid: false }
  }

  if (WEBUI_NULLABLE_STRING_KEYS.has(key)) {
    return value === null || typeof value === 'string' ? { valid: true, value } : { valid: false }
  }

  if (WEBUI_PROPERTY_DATA_KEYS.has(key)) {
    return isValidPropertyData(value) ? { valid: true, value } : { valid: false }
  }

  if (key === 'theme') {
    return isValidTheme(value) ? { valid: true, value } : { valid: false }
  }

  if (key === 'uiTitleType') {
    return VALID_TITLE_OPTIONS.has(value) ? { valid: true, value } : { valid: false }
  }

  if (key === 'defaultTorrentDetailTab') {
    return VALID_TORRENT_DETAIL_TABS.has(value) ? { valid: true, value } : { valid: false }
  }

  if (key === 'paginationSize') {
    return typeof value === 'number' && Number.isInteger(value) && (value === -1 || value > 0) ? { valid: true, value } : { valid: false }
  }

  if (key === 'refreshInterval' || key === 'fileContentInterval') {
    return isFiniteNumber(value) && value > 0 ? { valid: true, value } : { valid: false }
  }

  if (key === 'searchEngineSortBy') {
    return isValidSearchSortByArray(value) ? { valid: true, value } : { valid: false }
  }

  if (key === 'searchPresets') {
    return Array.isArray(value) && value.every(isValidSearchPreset) ? { valid: true, value } : { valid: false }
  }

  if (key === 'tableColumnWidths') {
    return isValidTableColumnWidths(value) ? { valid: true, value } : { valid: false }
  }

  if (key === 'tagFavourites' || key === 'categoryFavourites') {
    return isSerializedStringSet(value) ? { valid: true, value } : { valid: false }
  }

  if (key === 'torrentSortFavourites') {
    const validated = validateTorrentSortFavourites(value)
    return validated !== null ? { valid: true, value: validated } : { valid: false }
  }

  return { valid: true, value }
}

function validateSortCriterias(value: unknown): NonNullable<FilterPreset['sortCriterias']> | null {
  if (!Array.isArray(value) || value.length === 0) return null

  const migrated = migrateShareLimitSortKeys({ sortCriterias: value }).sortCriterias
  if (!Array.isArray(migrated) || migrated.length === 0) return null

  const result: NonNullable<FilterPreset['sortCriterias']> = []
  for (const entry of migrated) {
    if (!isPlainObject(entry)) return null
    if (typeof entry.value !== 'string' || !hasOwn(comparatorMap, entry.value)) return null
    if (typeof entry.reverse !== 'boolean') return null
    result.push({ value: entry.value as keyof typeof comparatorMap, reverse: entry.reverse })
  }

  return result
}

function validateFilterPreset(value: unknown): FilterPreset | null {
  if (!isPlainObject(value)) return null
  if (hasOwn(value, 'categoryFilter') && !isStringArray(value.categoryFilter)) return null

  const migrated = migrateShareLimitSortKeys(migrateLegacyCategoryFilter(value as Record<string, any>))

  if (typeof migrated.id !== 'string' || migrated.id.trim().length === 0) return null
  if (typeof migrated.name !== 'string' || migrated.name.trim().length === 0) return null
  if (!isValidFilterType(migrated.filterType)) return null
  if (typeof migrated.textFilter !== 'string') return null
  if (!Array.isArray(migrated.statusFilter) || !migrated.statusFilter.every(isValidTorrentState)) return null
  if (!isStringArray(migrated.categoryFilterInclude)) return null
  if (!isStringArray(migrated.categoryFilterExclude)) return null
  if (!isNullableStringArray(migrated.tagFilterInclude)) return null
  if (!isNullableStringArray(migrated.tagFilterExclude)) return null
  if (!isValidFilterType(migrated.tagFilterType)) return null
  if (!isTrackerFilterArray(migrated.trackerFilterInclude)) return null
  if (!isTrackerFilterArray(migrated.trackerFilterExclude)) return null
  if (!isValidFilterType(migrated.trackerFilterType)) return null

  let sortCriterias: FilterPreset['sortCriterias']
  if (hasOwn(migrated, 'sortCriterias') && migrated.sortCriterias !== undefined) {
    const validatedSort = validateSortCriterias(migrated.sortCriterias)
    if (!validatedSort) return null
    sortCriterias = validatedSort
  }

  const preset: FilterPreset = {
    id: migrated.id,
    name: migrated.name,
    filterType: migrated.filterType,
    textFilter: migrated.textFilter,
    statusFilter: [...migrated.statusFilter],
    categoryFilterInclude: [...migrated.categoryFilterInclude],
    categoryFilterExclude: [...migrated.categoryFilterExclude],
    tagFilterInclude: [...migrated.tagFilterInclude],
    tagFilterExclude: [...migrated.tagFilterExclude],
    tagFilterType: migrated.tagFilterType,
    trackerFilterInclude: [...migrated.trackerFilterInclude],
    trackerFilterExclude: [...migrated.trackerFilterExclude],
    trackerFilterType: migrated.trackerFilterType,
  }

  if (sortCriterias) {
    preset.sortCriterias = sortCriterias
  }

  return preset
}

function validateFilterPresets(value: unknown): FilterPreset[] | null {
  if (!Array.isArray(value)) return null

  const result: FilterPreset[] = []
  for (const entry of value) {
    const validated = validateFilterPreset(entry)
    if (!validated) return null
    result.push(validated)
  }

  return result
}

function validatePickedField(storageKey: SettingsStorageKey, key: string, value: unknown): { valid: true; value: unknown } | { valid: false } {
  if (storageKey === 'vuetorrent_history' && key === 'historySize') {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
      return { valid: true, value }
    }
    return { valid: false }
  }

  if (storageKey === 'vuetorrent_dashboard' && key === 'displayMode') {
    if (VALID_DISPLAY_MODES.has(value)) {
      return { valid: true, value }
    }
    return { valid: false }
  }

  if (storageKey === 'vuetorrent_filterPresets' && key === 'filterPresets') {
    const validated = validateFilterPresets(value)
    return validated !== null ? { valid: true, value: validated } : { valid: false }
  }

  if (storageKey === 'vuetorrent_torrents') {
    if (key === 'sortCriterias') {
      const validated = validateSortCriterias(value)
      return validated !== null ? { valid: true, value: validated } : { valid: false }
    }
    if (key === 'filterType' || key === 'tagFilterType' || key === 'trackerFilterType') {
      return isValidFilterType(value) ? { valid: true, value } : { valid: false }
    }
  }

  return { valid: true, value }
}

type ExtractStoreResult = { status: 'ok'; value: Record<string, unknown> } | { status: 'empty' } | { status: 'invalid' }

function extractFullStoreSettings(storageKey: 'vuetorrent_webuiSettings' | 'vuetorrent_sidebarSettings', source: Record<string, unknown>, strict: boolean): ExtractStoreResult {
  const validated: Record<string, unknown> = {}
  const validator = storageKey === 'vuetorrent_sidebarSettings' ? validateSidebarField : validateWebuiField

  for (const key of Object.keys(source)) {
    const check = validator(key, source[key])
    if (!check.valid) {
      if (strict) return { status: 'invalid' }
      continue
    }
    validated[key] = check.value
  }

  return Object.keys(validated).length > 0 ? { status: 'ok', value: validated } : { status: 'empty' }
}

function extractStoreSettings(storageKey: SettingsStorageKey, value: unknown, strict: boolean): ExtractStoreResult {
  if (!isPlainObject(value)) return { status: 'invalid' }
  const config = STORE_EXPORT_CONFIG[storageKey]
  if (config.mode === 'full') {
    return extractFullStoreSettings(storageKey as 'vuetorrent_webuiSettings' | 'vuetorrent_sidebarSettings', value, strict)
  }

  const picked: Record<string, unknown> = {}
  for (const key of config.keys) {
    if (!hasOwn(value, key)) continue
    const validation = validatePickedField(storageKey, key, value[key])
    if (!validation.valid) {
      if (strict) return { status: 'invalid' }
      continue
    }
    picked[key] = validation.value
  }

  return Object.keys(picked).length > 0 ? { status: 'ok', value: picked } : { status: 'empty' }
}

interface PlannedWrite {
  key: SettingsStorageKey
  value: string
  previous: string | null
}

function buildPlannedStorageWrites(parsed: ParsedSettingsImport, storage: SettingsStorage): PlannedWrite[] {
  if (parsed.format === 'legacy') {
    return [
      {
        key: 'vuetorrent_webuiSettings',
        value: JSON.stringify(parsed.webuiSettings),
        previous: storage.getItem('vuetorrent_webuiSettings'),
      },
    ]
  }

  const writes: PlannedWrite[] = []
  for (const storageKey of SETTINGS_STORAGE_KEYS) {
    const incoming = parsed.settings[storageKey]
    if (!incoming) continue

    const previous = storage.getItem(storageKey)
    const config = STORE_EXPORT_CONFIG[storageKey]
    if (config.mode === 'full') {
      writes.push({ key: storageKey, value: JSON.stringify(incoming), previous })
    } else {
      const merged = { ...(previous ? parsePersistedObject(previous) : {}), ...incoming }
      writes.push({ key: storageKey, value: JSON.stringify(merged), previous })
    }
  }

  return writes
}

function rollbackStorageWrites(applied: ReadonlyArray<{ key: SettingsStorageKey; previous: string | null }>, storage: SettingsStorage) {
  // Remove newly created keys first to free storage quota before restoring prior values.
  for (let i = applied.length - 1; i >= 0; i--) {
    const { key, previous } = applied[i]
    if (previous !== null) continue
    try {
      storage.removeItem(key)
    } catch {
      // Best-effort rollback
    }
  }

  for (let i = applied.length - 1; i >= 0; i--) {
    const { key, previous } = applied[i]
    if (previous === null) continue
    try {
      storage.setItem(key, previous)
    } catch {
      // Best-effort rollback
    }
  }
}

function commitStorageWrites(
  parsed: ParsedSettingsImport,
  storage: SettingsStorage
): { ok: true; applied: Array<{ key: SettingsStorageKey; previous: string | null }> } | { ok: false } {
  const applied: Array<{ key: SettingsStorageKey; previous: string | null }> = []
  try {
    const writes = buildPlannedStorageWrites(parsed, storage)
    for (const { key, value, previous } of writes) {
      storage.setItem(key, value)
      applied.push({ key, previous })
    }
    return { ok: true, applied }
  } catch {
    rollbackStorageWrites(applied, storage)
    return { ok: false }
  }
}

function buildBackendSyncPayloads(parsed: ParsedSettingsImport): Array<{ key: SettingsStorageKey; value: string }> {
  const payloads: Array<{ key: SettingsStorageKey; value: string }> = []

  const webuiSettings = parsed.format === 'legacy' ? parsed.webuiSettings : parsed.settings.vuetorrent_webuiSettings
  if (webuiSettings) {
    const { uiTitleCustom: _excluded, ...syncedWebui } = webuiSettings
    if (Object.keys(syncedWebui).length > 0) {
      payloads.push({ key: 'vuetorrent_webuiSettings', value: JSON.stringify(syncedWebui) })
    }
  }

  if (parsed.format === 'legacy') {
    return payloads
  }

  const { vuetorrent_dashboard, vuetorrent_torrents, vuetorrent_filterPresets, vuetorrent_sidebarSettings } = parsed.settings

  if (vuetorrent_dashboard && hasOwn(vuetorrent_dashboard, 'displayMode')) {
    payloads.push({ key: 'vuetorrent_dashboard', value: JSON.stringify({ displayMode: vuetorrent_dashboard.displayMode }) })
  }

  if (vuetorrent_torrents && hasOwn(vuetorrent_torrents, 'sortCriterias')) {
    payloads.push({ key: 'vuetorrent_torrents', value: JSON.stringify({ sortCriterias: vuetorrent_torrents.sortCriterias }) })
  }

  if (vuetorrent_filterPresets && hasOwn(vuetorrent_filterPresets, 'filterPresets')) {
    payloads.push({ key: 'vuetorrent_filterPresets', value: JSON.stringify({ filterPresets: vuetorrent_filterPresets.filterPresets }) })
  }

  if (vuetorrent_sidebarSettings) {
    payloads.push({ key: 'vuetorrent_sidebarSettings', value: JSON.stringify(vuetorrent_sidebarSettings) })
  }

  return payloads
}

type BackendPreviousState = { existed: true; value: string } | { existed: false }

async function syncPayloadsToBackend(payloads: ReadonlyArray<{ key: SettingsStorageKey; value: string }>, backendClient: SettingsBackend): Promise<boolean> {
  // Capture all previous remote states before mutating any key so read failures abort cleanly without destructive rollbacks.
  const snapshots: Array<{ key: SettingsStorageKey; value: string; previous: BackendPreviousState }> = []

  for (const { key, value } of payloads) {
    let readResult: BackendReadResult
    try {
      readResult = await backendClient.read(key)
    } catch {
      return false
    }

    if (readResult.status === 'error') {
      return false
    }

    const previous: BackendPreviousState = readResult.status === 'found' ? { existed: true, value: readResult.value } : { existed: false }
    snapshots.push({ key, value, previous })
  }

  const applied: Array<{ key: SettingsStorageKey; previous: BackendPreviousState }> = []

  for (const { key, value, previous } of snapshots) {
    let ok: boolean
    try {
      ok = await backendClient.set(key, value)
    } catch {
      ok = false
    }

    if (!ok) {
      // A rejected request can still have stored the value, so restore this key too.
      applied.push({ key, previous })
      for (let i = applied.length - 1; i >= 0; i--) {
        const entry = applied[i]
        try {
          if (entry.previous.existed) {
            await backendClient.set(entry.key, entry.previous.value)
          } else {
            await backendClient.del(entry.key)
          }
        } catch {
          // Best-effort rollback
        }
      }
      return false
    }

    applied.push({ key, previous })
  }

  return true
}

export function exportSettings(storage: SettingsStorage): ExportedSettingsEnvelope | null {
  const settings: Partial<Record<SettingsStorageKey, Record<string, unknown>>> = {}

  for (const storageKey of SETTINGS_STORAGE_KEYS) {
    const parsed = readJsonObject(storage.getItem(storageKey))
    if (!parsed) continue

    const extracted = extractStoreSettings(storageKey, parsed, false)
    if (extracted.status === 'ok') {
      settings[storageKey] = extracted.value
    }
  }

  if (Object.keys(settings).length === 0) {
    return null
  }

  return {
    version: SETTINGS_EXPORT_VERSION,
    settings,
  }
}

export function parseSettingsImport(raw: string): ParsedSettingsImport | null {
  const parsed = readJsonObject(raw)
  if (!parsed) return null

  if (hasOwn(parsed, 'version')) {
    if (parsed.version !== SETTINGS_EXPORT_VERSION || !isPlainObject(parsed.settings)) return null

    const sanitized: Partial<Record<SettingsStorageKey, Record<string, unknown>>> = {}
    for (const storageKey of SETTINGS_STORAGE_KEYS) {
      if (!hasOwn(parsed.settings, storageKey)) continue
      const extracted = extractStoreSettings(storageKey, parsed.settings[storageKey], true)
      if (extracted.status === 'invalid') return null
      if (extracted.status === 'ok') {
        sanitized[storageKey] = extracted.value
      }
    }

    if (Object.keys(sanitized).length === 0) return null
    return { format: 'v2', settings: sanitized }
  }

  if (Object.keys(parsed).length === 0) return null
  return { format: 'legacy', webuiSettings: parsed }
}

export function importSettings(raw: string, storage: SettingsStorage): boolean {
  const parsed = parseSettingsImport(raw)
  if (!parsed) return false

  return commitStorageWrites(parsed, storage).ok
}

export async function applySettingsImport(raw: string, storage: SettingsStorage, backendClient?: SettingsBackend): Promise<SettingsImportResult> {
  const parsed = parseSettingsImport(raw)
  if (!parsed) return { ok: false, error: 'invalid' }

  const localCommit = commitStorageWrites(parsed, storage)
  if (!localCommit.ok) {
    return { ok: false, error: 'storage' }
  }

  if (backendClient?.isUp) {
    const backendPayloads = buildBackendSyncPayloads(parsed)
    const synced = await syncPayloadsToBackend(backendPayloads, backendClient)
    if (!synced) {
      rollbackStorageWrites(localCommit.applied, storage)
      return { ok: false, error: 'backend' }
    }
  }

  return { ok: true }
}
