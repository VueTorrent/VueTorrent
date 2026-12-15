import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useServerDirectoryFetcher } from './ServerDirectoryFetcher'
import { DirectoryContentMode } from '@/constants/qbit'
import { PathSelectionMode } from '@/constants/vuetorrent'
import { useAppStore } from '@/stores'
import { FsObject } from '@/types/qbit/models'

const { getDirectoryContent } = vi.hoisted(() => ({
  getDirectoryContent: vi.fn<(dirPath: string, mode?: DirectoryContentMode, withMetadata?: boolean) => Promise<string[] | FsObject[] | null>>(),
}))

vi.mock('@/services/qbit', () => ({
  default: { getDirectoryContent },
}))

describe('composables/useServerDirectoryFetcher', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAppStore().version = '5.0.0'
    getDirectoryContent.mockReset()
  })

  test('fetches a directory exactly once', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user'])

    const { load, entries } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    await load('/home/')

    expect(getDirectoryContent).toHaveBeenCalledTimes(1)
    expect(entries.value).toEqual([{ name: 'user', type: 'dir' }])
  })

  test('repeated load() with the same path is a no-op', async () => {
    getDirectoryContent.mockResolvedValue(['/home/user'])

    const { load } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    await load('/home/')
    await load('/home/')

    expect(getDirectoryContent).toHaveBeenCalledTimes(1)
  })

  test('a stale out-of-order response is discarded', async () => {
    let resolveFirst!: (value: string[] | null) => void
    getDirectoryContent.mockReturnValueOnce(new Promise(resolve => (resolveFirst = resolve))).mockResolvedValueOnce(['/var/second'])

    const { load, entries } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    const firstLoad = load('/home/')
    await load('/var/')
    expect(entries.value).toEqual([{ name: 'second', type: 'dir' }])

    // The first (slower) request resolves after the second -- it must not overwrite the newer result.
    resolveFirst(['/home/user'])
    await firstLoad
    expect(entries.value).toEqual([{ name: 'second', type: 'dir' }])
  })

  test('reset() clears all state and discards an in-flight request from before the reset', async () => {
    let resolveFetch!: (value: string[] | null) => void
    getDirectoryContent.mockReturnValueOnce(new Promise(resolve => (resolveFetch = resolve)))

    const { load, reset, path, entries, isLoading, error } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    const pending = load('/home/')
    expect(isLoading.value).toBe(true)

    reset()
    expect(path.value).toBeUndefined()
    expect(entries.value).toEqual([])
    expect(error.value).toBeNull()
    expect(isLoading.value).toBe(false)

    // The in-flight request resolves after the reset -- it must not resurrect any state.
    resolveFetch(['/home/user'])
    await pending
    expect(entries.value).toEqual([])
    expect(isLoading.value).toBe(false)
  })

  test('reset() allows the same directory to be fetched again', async () => {
    getDirectoryContent.mockResolvedValue(['/home/user'])

    const { load, reset } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    await load('/home/')
    reset()
    await load('/home/')

    expect(getDirectoryContent).toHaveBeenCalledTimes(2)
  })

  test('a stale response is discarded even when it targets the same path as the newer request', async () => {
    // This is the case plain path-comparison can't tell apart from a legitimate match:
    // leaving and revisiting the same directory while the first request is still in flight.
    let resolveFirst!: (value: string[] | null) => void
    getDirectoryContent.mockReturnValueOnce(new Promise(resolve => (resolveFirst = resolve)))

    const { load, reset, entries } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    const firstLoad = load('/home/')

    reset()
    getDirectoryContent.mockResolvedValueOnce(['/home/admin'])
    await load('/home/')
    expect(entries.value).toEqual([{ name: 'admin', type: 'dir' }])

    // The first (stale) request resolves after the second -- it must not overwrite the newer result.
    resolveFirst(['/home/user'])
    await firstLoad
    expect(entries.value).toEqual([{ name: 'admin', type: 'dir' }])
  })

  test('surfaces "not-found" when the directory does not exist', async () => {
    getDirectoryContent.mockResolvedValueOnce(null)

    const { load, entries, error } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    await load('/nope/')

    expect(entries.value).toEqual([])
    expect(error.value).toBe('not-found')
  })

  test('surfaces "unknown" when the request throws', async () => {
    getDirectoryContent.mockRejectedValueOnce(new Error('network error'))

    const { load, entries, error } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    await load('/home/')

    expect(entries.value).toEqual([])
    expect(error.value).toBe('unknown')
  })

  test('surfaces "unsupported-version" without querying the server when not on qBittorrent v5', async () => {
    useAppStore().version = '4.0.0'

    const { load, entries, error } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    await load('/home/')

    expect(getDirectoryContent).not.toHaveBeenCalled()
    expect(entries.value).toEqual([])
    expect(error.value).toBe('unsupported-version')
  })

  test('requests without metadata by default', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user'])

    const { load } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    await load('/home/')

    expect(getDirectoryContent).toHaveBeenCalledWith('/home/', DirectoryContentMode.ONLY_DIRECTORIES)
  })

  test('requests with metadata when withMetadata is true', async () => {
    useAppStore().version = '5.2.0'
    getDirectoryContent.mockResolvedValueOnce([{ name: 'user', type: 'dir', creation_date: 1, last_access_date: 2, last_modification_date: 3 }])

    const { load } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY, true)
    await load('/home/')

    expect(getDirectoryContent).toHaveBeenCalledWith('/home/', DirectoryContentMode.ONLY_DIRECTORIES, true)
  })

  test('toggles isLoading around the request', async () => {
    let resolveFetch!: (value: string[] | null) => void
    getDirectoryContent.mockReturnValueOnce(new Promise(resolve => (resolveFetch = resolve)))

    const { load, isLoading } = useServerDirectoryFetcher(PathSelectionMode.DIRECTORY)
    const pending = load('/home/')
    expect(isLoading.value).toBe(true)

    resolveFetch(['/home/user'])
    await pending
    expect(isLoading.value).toBe(false)
  })
})
