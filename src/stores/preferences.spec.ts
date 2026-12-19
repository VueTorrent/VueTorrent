import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { usePreferenceStore } from './preferences'

const mocks = vi.hoisted(() => ({ getPreferences: vi.fn(), setPreferences: vi.fn() }))

vi.mock('@/services/qbit', () => ({ default: mocks }))

function serverPrefs() {
  return { up_limit: 1024, save_path: '/a', scan_dirs: { '/x': 1 } }
}

beforeEach(() => {
  vi.clearAllMocks()
  setActivePinia(createTestingPinia({ stubActions: false }))
  mocks.getPreferences.mockResolvedValue(serverPrefs())
})

describe('stores/preferences', () => {
  test('fetch clones the snapshot into the draft', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    expect(store.draft).toEqual(store.preferences)
    expect(store.draft).not.toBe(store.preferences)
  })

  test('editing the draft leaves the snapshot untouched', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    store.draft!.up_limit = 5
    store.draft!.scan_dirs['/x'] = '/custom'
    expect(store.preferences!.up_limit).toBe(1024)
    expect(store.preferences!.scan_dirs['/x']).toBe(1)
  })

  test('diff contains only changed keys', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    expect(store.diff).toEqual({})
    store.draft!.save_path = '/b'
    expect(store.diff).toEqual({ save_path: '/b' })
  })

  test('isDirty follows the diff and resetDraft clears it', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    expect(store.isDirty).toBe(false)
    store.draft!.save_path = '/b'
    expect(store.isDirty).toBe(true)
    store.resetDraft()
    expect(store.isDirty).toBe(false)
    expect(store.draft!.save_path).toBe('/a')
  })

  test('saveDraft sends only the diff', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    store.draft!.up_limit = 2048
    await store.saveDraft()
    expect(mocks.setPreferences).toHaveBeenCalledExactlyOnceWith({ up_limit: 2048 })
  })

  test('saveDraft sends nothing when there are no changes', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    await store.saveDraft()
    expect(mocks.setPreferences).not.toHaveBeenCalled()
  })

  test('saveDraft does not refetch but merges saved values into the snapshot, a following fetchPreferences resyncs both', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    store.draft!.up_limit = 2048

    mocks.getPreferences.mockResolvedValue({ ...serverPrefs(), up_limit: 4096 })
    await store.saveDraft()

    expect(mocks.getPreferences).toHaveBeenCalledTimes(1)
    expect(store.preferences!.up_limit).toBe(2048)
    expect(store.isDirty).toBe(false)

    await store.fetchPreferences()

    expect(mocks.getPreferences).toHaveBeenCalledTimes(2)
    expect(store.preferences!.up_limit).toBe(4096)
    expect(store.draft!.up_limit).toBe(4096)
  })

  test('saveDraft keeps the draft dirty when the request fails', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    store.draft!.up_limit = 2048
    mocks.setPreferences.mockRejectedValueOnce(new Error('fail'))

    await expect(store.saveDraft()).rejects.toThrow('fail')

    expect(store.preferences!.up_limit).toBe(1024)
    expect(store.isDirty).toBe(true)
  })

  test('refreshPreferences updates the snapshot but keeps unsaved edits', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    store.draft!.up_limit = 2048

    mocks.getPreferences.mockResolvedValue({ ...serverPrefs(), save_path: '/changed-on-server' })
    await store.refreshPreferences()

    expect(store.preferences!.save_path).toBe('/changed-on-server')
    expect(store.draft!.save_path).toBe('/changed-on-server')
    expect(store.draft!.up_limit).toBe(2048)
    await store.saveDraft()
    expect(mocks.setPreferences).toHaveBeenLastCalledWith({ up_limit: 2048 })
  })

  test('patchPreferences sends the payload and keeps unrelated unsaved edits', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    store.draft!.up_limit = 2048

    await store.patchPreferences({ save_path: '/patched' })

    expect(mocks.setPreferences).toHaveBeenCalledExactlyOnceWith({ save_path: '/patched' })
    expect(mocks.getPreferences).toHaveBeenCalledTimes(1)
    expect(store.preferences!.save_path).toBe('/patched')
    expect(store.draft!.save_path).toBe('/patched')
    expect(store.draft!.up_limit).toBe(2048)
    await store.saveDraft()
    expect(mocks.setPreferences).toHaveBeenLastCalledWith({ up_limit: 2048 })
  })

  test('patchPreferences changes nothing locally when the request fails', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    mocks.setPreferences.mockRejectedValueOnce(new Error('fail'))

    await expect(store.patchPreferences({ save_path: '/patched' })).rejects.toThrow('fail')

    expect(store.preferences!.save_path).toBe('/a')
    expect(store.draft!.save_path).toBe('/a')
  })

  test('refreshPreferences overwrites the listed keys even if edited, and keeps other edits', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    store.draft!.up_limit = 2048
    store.draft!.save_path = '/my-edit'

    mocks.getPreferences.mockResolvedValue({ ...serverPrefs(), save_path: '/server-value' })
    await store.refreshPreferences(['save_path'])

    expect(store.draft!.save_path).toBe('/server-value')
    expect(store.draft!.up_limit).toBe(2048)
    await store.saveDraft()
    expect(mocks.setPreferences).toHaveBeenLastCalledWith({ up_limit: 2048 })
  })

  test('fetchPreferences still discards unsaved edits', async () => {
    const store = usePreferenceStore()
    await store.fetchPreferences()
    store.draft!.up_limit = 2048
    await store.fetchPreferences()
    expect(store.draft!.up_limit).toBe(1024)
    await store.saveDraft()
    expect(mocks.setPreferences).not.toHaveBeenCalled()
  })
})
