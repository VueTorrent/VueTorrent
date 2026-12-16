import { describe, expect, test } from 'vitest'
import { getPreferencesDiff } from './preferences'
import type AppPreferences from '@/types/qbit/models/AppPreferences'

function make(o: Record<string, unknown> = {}) {
  return { up_limit: 0, dl_limit: 1024, save_path: '/a', scan_dirs: { '/x': 1 }, ...o } as unknown as AppPreferences
}

describe('helpers/preferences/getPreferencesDiff', () => {
  test('returns empty object when nothing changed', () => {
    expect(getPreferencesDiff(make(), make())).toEqual({})
  })

  test('returns only changed scalar keys', () => {
    expect(getPreferencesDiff(make(), make({ up_limit: 2048 }))).toEqual({ up_limit: 2048 })
  })

  test('detects nested object changes and sends the whole value', () => {
    expect(getPreferencesDiff(make(), make({ scan_dirs: { '/x': 1, '/y': 'path' } }))).toEqual({ scan_dirs: { '/x': 1, '/y': 'path' } })
    expect(getPreferencesDiff(make(), make({ scan_dirs: { '/x': 2 } }))).toEqual({ scan_dirs: { '/x': 2 } })
  })

  test('includes keys that are absent from the base', () => {
    expect(getPreferencesDiff(make(), make({ add_stopped_enabled: true }))).toEqual({ add_stopped_enabled: true })
  })

  test('ignores keys that are undefined in the draft', () => {
    expect(getPreferencesDiff(make({ web_ui_password: 'x' }), make({ web_ui_password: undefined }))).toEqual({})
  })
})
