import { parsePersistedObject } from './json'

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

export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>

export interface ExportedSettingsEnvelope {
  version: typeof SETTINGS_EXPORT_VERSION
  settings: Partial<Record<SettingsStorageKey, Record<string, unknown>>>
}

export type ParsedSettingsImport =
  { format: 'v2'; settings: Partial<Record<SettingsStorageKey, Record<string, unknown>>> } | { format: 'legacy'; webuiSettings: Record<string, unknown> }

type StoreExportConfig = { readonly mode: 'full' } | { readonly mode: 'pick'; readonly keys: readonly string[] }

const STORE_EXPORT_CONFIG: Record<SettingsStorageKey, StoreExportConfig> = {
  vuetorrent_webuiSettings: { mode: 'full' },
  vuetorrent_sidebarSettings: { mode: 'full' },
  vuetorrent_filterPresets: { mode: 'pick', keys: ['filterPresets'] },
  vuetorrent_dashboard: { mode: 'pick', keys: ['displayMode'] },
  vuetorrent_torrents: { mode: 'pick', keys: ['sortCriterias', 'filterType', 'tagFilterType', 'trackerFilterType'] },
  vuetorrent_history: { mode: 'pick', keys: ['historySize'] },
}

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

function sanitizePickedFields(storageKey: SettingsStorageKey, source: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const picked: Record<string, unknown> = {}
  for (const key of keys) {
    if (!hasOwn(source, key)) continue
    const value = source[key]
    if (storageKey === 'vuetorrent_history' && key === 'historySize') {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) continue
    }
    if (storageKey === 'vuetorrent_filterPresets' && key === 'filterPresets') {
      if (!Array.isArray(value)) continue
    }
    picked[key] = value
  }
  return picked
}

function extractStoreSettings(storageKey: SettingsStorageKey, value: unknown): Record<string, unknown> | null {
  if (!isPlainObject(value)) return null
  const config = STORE_EXPORT_CONFIG[storageKey]
  if (config.mode === 'full') return value

  const picked = sanitizePickedFields(storageKey, value, config.keys)
  return Object.keys(picked).length > 0 ? picked : null
}

export function exportSettings(storage: SettingsStorage): ExportedSettingsEnvelope | null {
  const settings: Partial<Record<SettingsStorageKey, Record<string, unknown>>> = {}

  for (const storageKey of SETTINGS_STORAGE_KEYS) {
    const parsed = readJsonObject(storage.getItem(storageKey))
    if (!parsed) continue

    const extracted = extractStoreSettings(storageKey, parsed)
    if (extracted) {
      settings[storageKey] = extracted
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
      const extracted = extractStoreSettings(storageKey, parsed.settings[storageKey])
      if (extracted) {
        sanitized[storageKey] = extracted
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

  if (parsed.format === 'legacy') {
    storage.setItem('vuetorrent_webuiSettings', JSON.stringify(parsed.webuiSettings))
    return true
  }

  for (const storageKey of SETTINGS_STORAGE_KEYS) {
    const incoming = parsed.settings[storageKey]
    if (!incoming) continue

    const config = STORE_EXPORT_CONFIG[storageKey]
    if (config.mode === 'full') {
      storage.setItem(storageKey, JSON.stringify(incoming))
    } else {
      const existing = storage.getItem(storageKey)
      const merged = { ...(existing ? parsePersistedObject(existing) : {}), ...incoming }
      storage.setItem(storageKey, JSON.stringify(merged))
    }
  }

  return true
}
