import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { sortPathSuggestions, useTextServerPathBrowser } from './TextServerPathBrowser'
import { DirectoryContentMode } from '@/constants/qbit'
import { PathSelectionMode } from '@/constants/vuetorrent'
import { useAppStore } from '@/stores'

const { getDirectoryContent } = vi.hoisted(() => ({
  getDirectoryContent: vi.fn<(dirPath: string, mode?: DirectoryContentMode) => Promise<string[] | null>>(),
}))

vi.mock('@/services/qbit', () => ({
  default: { getDirectoryContent },
}))

describe('composables/useTextServerPathBrowser', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAppStore().version = '5.0.0'
    getDirectoryContent.mockReset()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('queries the nearest directory of a partial/non-existent segment', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/var/qbit/logs'])

    const { updateDirContent } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)
    void updateDirContent('/var/qbit/log')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledWith('/var/qbit/', DirectoryContentMode.ONLY_DIRECTORIES)
  })

  test('typing a value that matches a known suggestion still queries its parent', async () => {
    // guards against prematurely fetching into e.g. "/home/user" while the user may still be
    // typing towards a sibling like "/home/user1"
    getDirectoryContent.mockResolvedValueOnce(['/home/user', '/home/user1'])

    const { updateDirContent } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)
    void updateDirContent('/home/user')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledWith('/home/', DirectoryContentMode.ONLY_DIRECTORIES)
  })

  test('does not refetch the same directory when editing within the same last segment', async () => {
    getDirectoryContent.mockResolvedValue(['/home/user'])

    const { updateDirContent } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/home/us')
    await vi.advanceTimersByTimeAsync(500)
    void updateDirContent('/home/use')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(1)
    expect(getDirectoryContent).toHaveBeenCalledWith('/home/', DirectoryContentMode.ONLY_DIRECTORIES)
  })

  test('does refetch once the resolved directory actually changes', async () => {
    getDirectoryContent.mockResolvedValue(['/home/user'])

    const { updateDirContent } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/home/us')
    await vi.advanceTimersByTimeAsync(500)
    void updateDirContent('/var/log')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(2)
  })

  test('refetches a directory after it was cleared in between', async () => {
    getDirectoryContent.mockResolvedValue(['/home/user'])

    const { updateDirContent } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/home/us')
    await vi.advanceTimersByTimeAsync(500)
    void updateDirContent('')
    await vi.advanceTimersByTimeAsync(500)
    void updateDirContent('/home/use')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(2)
  })

  test('a null response (directory does not exist) clears directories and files', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/var/old-stale-result'])
    const { directories, files, updateDirContent } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/var/')
    await vi.advanceTimersByTimeAsync(500)
    expect(directories.value).toEqual(new Set(['/var/old-stale-result']))
    expect(files.value).toEqual([])

    getDirectoryContent.mockResolvedValueOnce(null)
    void updateDirContent('/var/nope/x')
    await vi.advanceTimersByTimeAsync(500)
    expect(directories.value).toEqual(new Set())
    expect(files.value).toEqual([])
  })

  test('does not query the server when not on qBittorrent v5', async () => {
    useAppStore().version = '4.0.0'
    const { updateDirContent } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/var/x')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).not.toHaveBeenCalled()
  })

  test('toggles isFetchingServerItems around the request', async () => {
    let resolveFetch!: (value: string[] | null) => void
    getDirectoryContent.mockReturnValueOnce(new Promise(resolve => (resolveFetch = resolve)))

    const { isFetchingServerItems, updateDirContent } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)
    void updateDirContent('/var/x')
    await vi.advanceTimersByTimeAsync(500)
    expect(isFetchingServerItems.value).toBe(true)

    resolveFetch(['/var/y'])
    await vi.advanceTimersByTimeAsync(0)
    expect(isFetchingServerItems.value).toBe(false)
  })

  test('PathSelectionMode.DIRECTORY issues a single request, and every returned item is a directory', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user', '/home/admin'])

    const { directories, files, updateDirContent } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)
    void updateDirContent('/home/')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(1)
    expect(directories.value).toEqual(new Set(['/home/user', '/home/admin']))
    expect(files.value).toEqual([])
  })

  describe('PathSelectionMode.FILE', () => {
    test('fetches directories and files separately to reconstruct type info', async () => {
      getDirectoryContent.mockResolvedValueOnce(['/home/user']).mockResolvedValueOnce(['/home/readme.txt'])

      const { updateDirContent } = useTextServerPathBrowser(PathSelectionMode.FILE)
      void updateDirContent('/home/')
      await vi.advanceTimersByTimeAsync(500)

      expect(getDirectoryContent).toHaveBeenCalledTimes(2)
      expect(getDirectoryContent).toHaveBeenNthCalledWith(1, '/home/', DirectoryContentMode.ONLY_DIRECTORIES)
      expect(getDirectoryContent).toHaveBeenNthCalledWith(2, '/home/', DirectoryContentMode.ONLY_FILES)
    })

    test('tracks directories and files as separate lists', async () => {
      getDirectoryContent.mockResolvedValueOnce(['/home/user', '/home/admin']).mockResolvedValueOnce(['/home/readme.txt'])

      const { directories, files, updateDirContent } = useTextServerPathBrowser(PathSelectionMode.FILE)
      void updateDirContent('/home/')
      await vi.advanceTimersByTimeAsync(500)

      expect(directories.value).toEqual(new Set(['/home/user', '/home/admin']))
      expect(files.value).toEqual(['/home/readme.txt'])
    })

    test('a partial failure (one of the two requests returns null) clears both directories and files', async () => {
      getDirectoryContent.mockResolvedValueOnce(['/home/user']).mockResolvedValueOnce(null)

      const { directories, files, updateDirContent } = useTextServerPathBrowser(PathSelectionMode.FILE)
      void updateDirContent('/home/')
      await vi.advanceTimersByTimeAsync(500)

      expect(directories.value).toEqual(new Set())
      expect(files.value).toEqual([])
    })
  })

  test('PathSelectionMode.ANY fetches and tracks directories/files exactly like FILE', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user']).mockResolvedValueOnce(['/home/readme.txt'])

    const { directories, files, updateDirContent } = useTextServerPathBrowser(PathSelectionMode.ANY)
    void updateDirContent('/home/')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(2)
    expect(directories.value).toEqual(new Set(['/home/user']))
    expect(files.value).toEqual(['/home/readme.txt'])
  })

  describe('updateDirContentNow', () => {
    test('fetches immediately, without waiting for the debounce', async () => {
      getDirectoryContent.mockResolvedValueOnce(['/home/user'])

      const { directories, updateDirContentNow } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)
      await updateDirContentNow('/home/')

      expect(getDirectoryContent).toHaveBeenCalledTimes(1)
      expect(directories.value).toEqual(new Set(['/home/user']))
    })

    test('cancels a pending debounced call so it cannot overwrite the immediate result', async () => {
      getDirectoryContent.mockResolvedValue(['/home/user'])

      const { updateDirContent, updateDirContentNow } = useTextServerPathBrowser(PathSelectionMode.DIRECTORY)
      void updateDirContent('/home/us')
      await updateDirContentNow('/home/user/')
      await vi.advanceTimersByTimeAsync(500)

      expect(getDirectoryContent).toHaveBeenCalledTimes(1)
      expect(getDirectoryContent).toHaveBeenCalledWith('/home/user/', DirectoryContentMode.ONLY_DIRECTORIES)
    })
  })

  describe('confirmSelection', () => {
    async function withFetchedDirectory(selectionMode: PathSelectionMode, dirs: string[], files: string[] = [], queryDir = '/home/') {
      if (selectionMode === PathSelectionMode.FILE || selectionMode === PathSelectionMode.ANY) {
        getDirectoryContent.mockResolvedValueOnce(dirs).mockResolvedValueOnce(files)
      } else {
        getDirectoryContent.mockResolvedValueOnce(dirs)
      }
      const result = useTextServerPathBrowser(selectionMode)
      void result.updateDirContent(queryDir)
      await vi.advanceTimersByTimeAsync(500)
      return result
    }

    test('appends a separator to a known directory so it can be browsed into', async () => {
      const { confirmSelection } = await withFetchedDirectory(PathSelectionMode.DIRECTORY, ['/home/user'])
      expect(confirmSelection('/home/user')).toBe('/home/user/')
    })

    test('matches the separator style already used in the value', async () => {
      const { confirmSelection } = await withFetchedDirectory(PathSelectionMode.DIRECTORY, ['C:\\dir1\\dir2'], [], 'C:\\dir1\\')
      expect(confirmSelection('C:\\dir1\\dir2')).toBe('C:\\dir1\\dir2\\')
    })

    test('leaves a value that already ends in a separator unchanged', async () => {
      const { confirmSelection } = await withFetchedDirectory(PathSelectionMode.DIRECTORY, ['/home/user/'])
      expect(confirmSelection('/home/user/')).toBe('/home/user/')
    })

    test('leaves a value that is not a known directory unchanged', async () => {
      const { confirmSelection } = await withFetchedDirectory(PathSelectionMode.DIRECTORY, ['/home/user'])
      expect(confirmSelection('/home/use')).toBe('/home/use')
    })

    test('leaves a known file unchanged, even though it is a known suggestion', async () => {
      const { confirmSelection } = await withFetchedDirectory(PathSelectionMode.FILE, ['/home/user'], ['/home/readme.txt'])
      expect(confirmSelection('/home/readme.txt')).toBe('/home/readme.txt')
    })
  })
})

describe('sortPathSuggestions', () => {
  test('directories sort before files for a mixed result set', () => {
    const result = sortPathSuggestions('/home/', new Set(['/home/zzz-dir']), ['/home/aaa-file.txt'], [])

    expect(result.indexOf('/home/zzz-dir')).toBeLessThan(result.indexOf('/home/aaa-file.txt'))
  })

  test('history items nest right below the server directory they belong to, with server files last', () => {
    const result = sortPathSuggestions('/', new Set(['/storage', '/test']), ['/item.txt'], ['/storage/item.txt', '/test/a.txt', '/test/test'])

    expect(result).toEqual(['/storage', '/storage/item.txt', '/test', '/test/a.txt', '/test/test', '/item.txt'])
  })

  test('history items with no server data at all are shown as a flat sorted list, with no grouping', () => {
    // Pushing a path and something nested under it would be grouped together if any
    // server directory was known -- with none, they must stay flat and merely sorted.
    const result = sortPathSuggestions('', new Set(), [], ['/storage', '/apple.txt', '/storage/item.txt'])

    expect(result).toEqual(['/apple.txt', '/storage', '/storage/item.txt'])
  })

  test('a server directory with no nested items still sorts before server files', () => {
    const result = sortPathSuggestions('/', new Set(['/empty']), ['/file.txt'], [])

    expect(result).toEqual(['/empty', '/file.txt'])
  })

  test('a history item nested under nothing merges lexicographically with server files', () => {
    const result = sortPathSuggestions('/', new Set(), ['/zebra.txt'], ['/apple.txt'])

    expect(result).toEqual(['/apple.txt', '/zebra.txt'])
  })
})
