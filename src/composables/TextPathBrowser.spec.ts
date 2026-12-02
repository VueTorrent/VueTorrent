import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { useTextPathBrowser } from './TextPathBrowser'
import { DirectoryContentMode } from '@/constants/qbit'
import { PathSelectionMode } from '@/constants/vuetorrent'
import { useAppStore } from '@/stores'

const { getDirectoryContent } = vi.hoisted(() => ({
  getDirectoryContent: vi.fn<(dirPath: string, mode?: DirectoryContentMode) => Promise<string[] | null>>(),
}))

vi.mock('@/services/qbit', () => ({
  default: { getDirectoryContent },
}))

describe('composables/useTextPathBrowser', () => {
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

    const { updateDirContent } = useTextPathBrowser(PathSelectionMode.DIRECTORY)
    void updateDirContent('/var/qbit/log')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledWith('/var/qbit/', DirectoryContentMode.ONLY_DIRECTORIES)
  })

  test('typing a value that matches a known suggestion still queries its parent', async () => {
    // guards against prematurely fetching into e.g. "/home/user" while the user may still be
    // typing towards a sibling like "/home/user1"
    getDirectoryContent.mockResolvedValueOnce(['/home/user', '/home/user1'])

    const { updateDirContent } = useTextPathBrowser(PathSelectionMode.DIRECTORY)
    void updateDirContent('/home/user')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledWith('/home/', DirectoryContentMode.ONLY_DIRECTORIES)
  })

  test('does not refetch the same directory when editing within the same last segment', async () => {
    getDirectoryContent.mockResolvedValue(['/home/user'])

    const { updateDirContent } = useTextPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/home/us')
    await vi.advanceTimersByTimeAsync(500)
    void updateDirContent('/home/use')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(1)
    expect(getDirectoryContent).toHaveBeenCalledWith('/home/', DirectoryContentMode.ONLY_DIRECTORIES)
  })

  test('does refetch once the resolved directory actually changes', async () => {
    getDirectoryContent.mockResolvedValue(['/home/user'])

    const { updateDirContent } = useTextPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/home/us')
    await vi.advanceTimersByTimeAsync(500)
    void updateDirContent('/var/log')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(2)
  })

  test('refetches a directory after it was cleared in between', async () => {
    getDirectoryContent.mockResolvedValue(['/home/user'])

    const { updateDirContent } = useTextPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/home/us')
    await vi.advanceTimersByTimeAsync(500)
    void updateDirContent('')
    await vi.advanceTimersByTimeAsync(500)
    void updateDirContent('/home/use')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(2)
  })

  test('a null response (directory does not exist) clears serverItems and directories', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/var/qbit/old-stale-result'])
    const { serverItems, directories, updateDirContent } = useTextPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/var/')
    await vi.advanceTimersByTimeAsync(500)
    expect(serverItems.value).toEqual(['/var/qbit/old-stale-result'])
    expect(directories.value).toEqual(new Set(['/var/qbit/old-stale-result']))

    getDirectoryContent.mockResolvedValueOnce(null)
    void updateDirContent('/var/nope/x')
    await vi.advanceTimersByTimeAsync(500)
    expect(serverItems.value).toEqual([])
    expect(directories.value).toEqual(new Set())
  })

  test('does not query the server when not on qBittorrent v5', async () => {
    useAppStore().version = '4.0.0'
    const { updateDirContent } = useTextPathBrowser(PathSelectionMode.DIRECTORY)

    void updateDirContent('/var/x')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).not.toHaveBeenCalled()
  })

  test('toggles isFetchingServerItems around the request', async () => {
    let resolveFetch!: (value: string[] | null) => void
    getDirectoryContent.mockReturnValueOnce(new Promise(resolve => (resolveFetch = resolve)))

    const { isFetchingServerItems, updateDirContent } = useTextPathBrowser(PathSelectionMode.DIRECTORY)
    void updateDirContent('/var/x')
    await vi.advanceTimersByTimeAsync(500)
    expect(isFetchingServerItems.value).toBe(true)

    resolveFetch(['/var/y'])
    await vi.advanceTimersByTimeAsync(0)
    expect(isFetchingServerItems.value).toBe(false)
  })

  test('PathSelectionMode.DIRECTORY issues a single request, and every returned item is a directory', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user', '/home/admin'])

    const { serverItems, directories, updateDirContent } = useTextPathBrowser(PathSelectionMode.DIRECTORY)
    void updateDirContent('/home/')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(1)
    expect(serverItems.value).toEqual(['/home/user', '/home/admin'])
    expect(directories.value).toEqual(new Set(['/home/user', '/home/admin']))
  })

  describe('PathSelectionMode.FILE', () => {
    test('fetches directories and files separately to reconstruct type info', async () => {
      getDirectoryContent.mockResolvedValueOnce(['/home/user']).mockResolvedValueOnce(['/home/readme.txt'])

      const { updateDirContent } = useTextPathBrowser(PathSelectionMode.FILE)
      void updateDirContent('/home/')
      await vi.advanceTimersByTimeAsync(500)

      expect(getDirectoryContent).toHaveBeenCalledTimes(2)
      expect(getDirectoryContent).toHaveBeenNthCalledWith(1, '/home/', DirectoryContentMode.ONLY_DIRECTORIES)
      expect(getDirectoryContent).toHaveBeenNthCalledWith(2, '/home/', DirectoryContentMode.ONLY_FILES)
    })

    test('merges into serverItems as directories first, then files, and tracks the directory set', async () => {
      getDirectoryContent.mockResolvedValueOnce(['/home/user', '/home/admin']).mockResolvedValueOnce(['/home/readme.txt'])

      const { serverItems, directories, updateDirContent } = useTextPathBrowser(PathSelectionMode.FILE)
      void updateDirContent('/home/')
      await vi.advanceTimersByTimeAsync(500)

      expect(serverItems.value).toEqual(['/home/user', '/home/admin', '/home/readme.txt'])
      expect(directories.value).toEqual(new Set(['/home/user', '/home/admin']))
    })

    test('a partial failure (one of the two requests returns null) clears both serverItems and directories', async () => {
      getDirectoryContent.mockResolvedValueOnce(['/home/user']).mockResolvedValueOnce(null)

      const { serverItems, directories, updateDirContent } = useTextPathBrowser(PathSelectionMode.FILE)
      void updateDirContent('/home/')
      await vi.advanceTimersByTimeAsync(500)

      expect(serverItems.value).toEqual([])
      expect(directories.value).toEqual(new Set())
    })
  })

  test('PathSelectionMode.ANY fetches and merges exactly like FILE', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user']).mockResolvedValueOnce(['/home/readme.txt'])

    const { serverItems, directories, updateDirContent } = useTextPathBrowser(PathSelectionMode.ANY)
    void updateDirContent('/home/')
    await vi.advanceTimersByTimeAsync(500)

    expect(getDirectoryContent).toHaveBeenCalledTimes(2)
    expect(serverItems.value).toEqual(['/home/user', '/home/readme.txt'])
    expect(directories.value).toEqual(new Set(['/home/user']))
  })

  describe('updateDirContentNow', () => {
    test('fetches immediately, without waiting for the debounce', async () => {
      getDirectoryContent.mockResolvedValueOnce(['/home/user'])

      const { serverItems, updateDirContentNow } = useTextPathBrowser(PathSelectionMode.DIRECTORY)
      await updateDirContentNow('/home/')

      expect(getDirectoryContent).toHaveBeenCalledTimes(1)
      expect(serverItems.value).toEqual(['/home/user'])
    })

    test('cancels a pending debounced call so it cannot overwrite the immediate result', async () => {
      getDirectoryContent.mockResolvedValue(['/home/user'])

      const { updateDirContent, updateDirContentNow } = useTextPathBrowser(PathSelectionMode.DIRECTORY)
      void updateDirContent('/home/us')
      await updateDirContentNow('/home/user/')
      await vi.advanceTimersByTimeAsync(500)

      expect(getDirectoryContent).toHaveBeenCalledTimes(1)
      expect(getDirectoryContent).toHaveBeenCalledWith('/home/user/', DirectoryContentMode.ONLY_DIRECTORIES)
    })
  })

  describe('confirmSelection', () => {
    async function withFetchedDirectory(selectionMode: PathSelectionMode, dirs: string[], files: string[] = []) {
      if (selectionMode === PathSelectionMode.FILE || selectionMode === PathSelectionMode.ANY) {
        getDirectoryContent.mockResolvedValueOnce(dirs).mockResolvedValueOnce(files)
      } else {
        getDirectoryContent.mockResolvedValueOnce(dirs)
      }
      const result = useTextPathBrowser(selectionMode)
      void result.updateDirContent('/home/')
      await vi.advanceTimersByTimeAsync(500)
      return result
    }

    test('appends a separator to a known directory so it can be browsed into', async () => {
      const { confirmSelection } = await withFetchedDirectory(PathSelectionMode.DIRECTORY, ['/home/user'])
      expect(confirmSelection('/home/user')).toBe('/home/user/')
    })

    test('matches the separator style already used in the value', async () => {
      const { confirmSelection } = await withFetchedDirectory(PathSelectionMode.DIRECTORY, ['C:\\dir1\\dir2'])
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
