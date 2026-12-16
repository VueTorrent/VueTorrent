import type AppPreferences from '@/types/qbit/models/AppPreferences'
import type { AppPreferencesPayload } from '@/types/qbit/payloads'

function isEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false

  if (Array.isArray(a) !== Array.isArray(b)) return false

  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false

  return keysA.every(
    key =>
      Object.prototype.hasOwnProperty.call(b, key)
      && isEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])
  )
}

/**
 * Compute the preferences that changed between `base` (server snapshot) and `draft` (local edits).
 * - A key is included only if its value differs (deep comparison).
 * - A key that is `undefined` in the draft is treated as "not edited" and never sent.
 */
export function getPreferencesDiff(base: AppPreferences, draft: AppPreferences): AppPreferencesPayload {
  const diff: Record<string, unknown> = {}

  for (const key of Object.keys(draft) as (keyof AppPreferences)[]) {
    const value = draft[key]
    if (value === undefined) continue
    if (!isEqual(base[key], value)) {
      diff[key] = value
    }
  }

  return diff
}
