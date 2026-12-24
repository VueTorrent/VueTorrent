import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { useServerDirectoryFetcher } from './ServerDirectoryFetcher'
import { useServerPathVisualBrowserNavigation, useServerPathVisualBrowser } from './ServerPathVisualBrowser'
import { DirectoryContentMode } from '@/constants/qbit'
import { PathNavigationDirection, PathSelectionMode } from '@/constants/vuetorrent'
import { useAppStore } from '@/stores'

const { getDirectoryContent } = vi.hoisted(() => ({
  getDirectoryContent: vi.fn<(dirPath: string, mode?: DirectoryContentMode, withMetadata?: boolean) => Promise<string[] | null>>(),
}))

vi.mock('@/services/qbit', () => ({
  default: { getDirectoryContent },
}))

function useBrowser(initialPath: string | undefined, mode: PathSelectionMode = PathSelectionMode.DIRECTORY) {
  return useServerPathVisualBrowser(initialPath, useServerDirectoryFetcher(mode))
}

describe('composables/useServerPathVisualBrowserNavigation', () => {
  describe('initial path', () => {
    test('keeps a directory path as-is', () => {
      const { currentPath } = useServerPathVisualBrowserNavigation('/home/user/')
      expect(currentPath.value).toBe('/home/user/')
    })

    test('resolves a file path to its containing directory', () => {
      const { currentPath } = useServerPathVisualBrowserNavigation('/home/user/file.txt')
      expect(currentPath.value).toBe('/home/user/')
    })

    test('opens inside the initial path when it is a directory without a trailing separator', () => {
      const { currentPath } = useServerPathVisualBrowserNavigation('/downloads/media/Films', '/', '/', true)
      expect(currentPath.value).toBe('/downloads/media/Films/')
    })

    test('falls back to root when a directory initial path has no separator', () => {
      const { currentPath } = useServerPathVisualBrowserNavigation('Films', '/', '/', true)
      expect(currentPath.value).toBe('/')
    })

    test('falls back to root when no initial path is given', () => {
      const { currentPath } = useServerPathVisualBrowserNavigation(undefined)
      expect(currentPath.value).toBe('/')
    })

    test('falls back to root when the initial path has no separator', () => {
      const { currentPath } = useServerPathVisualBrowserNavigation('nofile')
      expect(currentPath.value).toBe('/')
    })

    test('falls back to the given defaultRoot instead of / when provided', () => {
      const { currentPath } = useServerPathVisualBrowserNavigation(undefined, 'C:/')
      expect(currentPath.value).toBe('C:/')
    })

    test('falls back to the given defaultRoot when the initial path has no separator', () => {
      const { currentPath } = useServerPathVisualBrowserNavigation('nofile', 'C:/')
      expect(currentPath.value).toBe('C:/')
    })
  })

  describe('navigateTo', () => {
    test('updates currentPath and returns true', () => {
      const { currentPath, navigateTo } = useServerPathVisualBrowserNavigation('/home/')
      expect(navigateTo('/mnt/data/')).toBe(true)
      expect(currentPath.value).toBe('/mnt/data/')
    })

    test('is a no-op when navigating to the current path', () => {
      const { currentPath, navigateTo, canNavigate } = useServerPathVisualBrowserNavigation('/home/')
      expect(navigateTo('/home/')).toBe(false)
      expect(currentPath.value).toBe('/home/')
      expect(canNavigate(PathNavigationDirection.BACK)).toBe(false)
    })

    test('is a no-op for an empty path', () => {
      const { currentPath, navigateTo } = useServerPathVisualBrowserNavigation('/home/')
      expect(navigateTo('')).toBe(false)
      expect(currentPath.value).toBe('/home/')
    })

    test('pushes the previous path onto the history stack', () => {
      const { navigateTo, canNavigate } = useServerPathVisualBrowserNavigation('/home/')
      expect(canNavigate(PathNavigationDirection.BACK)).toBe(false)
      navigateTo('/mnt/')
      expect(canNavigate(PathNavigationDirection.BACK)).toBe(true)
    })
  })

  describe('navigate(PathNavigationDirection.UP)', () => {
    test('moves to the nearest parent directory', () => {
      const { currentPath, navigate } = useServerPathVisualBrowserNavigation('/home/user/')
      expect(navigate(PathNavigationDirection.UP)).toBe(true)
      expect(currentPath.value).toBe('/home/')
    })

    test('moves from a top-level directory to root (e.g. /mnt -> /)', () => {
      const { currentPath, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt')
      expect(navigate(PathNavigationDirection.UP)).toBe(true)
      expect(currentPath.value).toBe('/')
    })

    test('moves from a top-level directory with a trailing separator to root (e.g. /mnt/ -> /)', () => {
      const { currentPath, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt/')
      expect(navigate(PathNavigationDirection.UP)).toBe(true)
      expect(currentPath.value).toBe('/')
    })

    test('cannot navigate up from root', () => {
      const { currentPath, navigate } = useServerPathVisualBrowserNavigation('/')
      expect(navigate(PathNavigationDirection.UP)).toBe(false)
      expect(currentPath.value).toBe('/')
    })

    test('pushes the previous path onto the history stack', () => {
      const { navigate, canNavigate } = useServerPathVisualBrowserNavigation('/home/user/')
      expect(canNavigate(PathNavigationDirection.BACK)).toBe(false)
      navigate(PathNavigationDirection.UP)
      expect(canNavigate(PathNavigationDirection.BACK)).toBe(true)
    })

    test('moves up to a Windows drive root (e.g. C:/Users -> C:/)', () => {
      const { currentPath, navigate } = useServerPathVisualBrowserNavigation('C:/Users/foo/')
      expect(navigate(PathNavigationDirection.UP)).toBe(true)
      expect(currentPath.value).toBe('C:/Users/')
      expect(navigate(PathNavigationDirection.UP)).toBe(true)
      expect(currentPath.value).toBe('C:/')
    })

    test('moves up to a Windows drive root with backslashes (e.g. C:\\Users -> C:\\)', () => {
      const { currentPath, navigate } = useServerPathVisualBrowserNavigation('C:\\Users\\foo\\')
      expect(navigate(PathNavigationDirection.UP)).toBe(true)
      expect(currentPath.value).toBe('C:\\Users\\')
      expect(navigate(PathNavigationDirection.UP)).toBe(true)
      expect(currentPath.value).toBe('C:\\')
    })

    test('cannot navigate up from a Windows drive root', () => {
      const { currentPath, navigate } = useServerPathVisualBrowserNavigation('C:/')
      expect(navigate(PathNavigationDirection.UP)).toBe(false)
      expect(currentPath.value).toBe('C:/')
    })
  })

  describe('canNavigate(PathNavigationDirection.UP)', () => {
    test('is true when a parent directory exists', () => {
      const { canNavigate } = useServerPathVisualBrowserNavigation('/home/user/')
      expect(canNavigate(PathNavigationDirection.UP)).toBe(true)
    })

    test('is true for a top-level directory (its parent is root)', () => {
      const { canNavigate, navigateTo } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt')
      expect(canNavigate(PathNavigationDirection.UP)).toBe(true)
    })

    test('is false at root', () => {
      const { canNavigate } = useServerPathVisualBrowserNavigation('/')
      expect(canNavigate(PathNavigationDirection.UP)).toBe(false)
    })

    test('is true for a Windows path just below the drive root', () => {
      const { canNavigate } = useServerPathVisualBrowserNavigation('C:/Users/')
      expect(canNavigate(PathNavigationDirection.UP)).toBe(true)
    })

    test('is false at a Windows drive root', () => {
      const { canNavigate } = useServerPathVisualBrowserNavigation('C:/')
      expect(canNavigate(PathNavigationDirection.UP)).toBe(false)
    })

    test('updates reactively after navigating to root', () => {
      const { canNavigate, navigateTo } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt')
      expect(canNavigate(PathNavigationDirection.UP)).toBe(true)
      navigateTo('/')
      expect(canNavigate(PathNavigationDirection.UP)).toBe(false)
    })
  })

  describe('navigate(PathNavigationDirection.BACK)', () => {
    test('returns false and leaves currentPath unchanged when history is empty', () => {
      const { currentPath, navigate } = useServerPathVisualBrowserNavigation('/home/')
      expect(navigate(PathNavigationDirection.BACK)).toBe(false)
      expect(currentPath.value).toBe('/home/')
    })

    test('restores the previously visited path', () => {
      const { currentPath, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt/')
      expect(currentPath.value).toBe('/mnt/')
      expect(navigate(PathNavigationDirection.BACK)).toBe(true)
      expect(currentPath.value).toBe('/home/')
    })

    test('can pop multiple entries in LIFO order, and may land on a non-parent directory', () => {
      const { currentPath, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt/')
      navigateTo('/mnt/data/')

      expect(navigate(PathNavigationDirection.BACK)).toBe(true)
      expect(currentPath.value).toBe('/mnt/')

      expect(navigate(PathNavigationDirection.BACK)).toBe(true)
      expect(currentPath.value).toBe('/home/')

      expect(navigate(PathNavigationDirection.BACK)).toBe(false)
      expect(currentPath.value).toBe('/home/')
    })

    test('does not push a new history entry, so repeated BACK calls fully unwind', () => {
      const { canNavigate, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt/')
      navigateTo('/mnt/data/')
      expect(canNavigate(PathNavigationDirection.BACK)).toBe(true)

      navigate(PathNavigationDirection.BACK)
      navigate(PathNavigationDirection.BACK)
      expect(canNavigate(PathNavigationDirection.BACK)).toBe(false)
    })
  })

  describe('navigate(PathNavigationDirection.FORWARD)', () => {
    test('returns false and leaves currentPath unchanged when there is nothing to navigate forward to', () => {
      const { currentPath, navigate } = useServerPathVisualBrowserNavigation('/home/')
      expect(navigate(PathNavigationDirection.FORWARD)).toBe(false)
      expect(currentPath.value).toBe('/home/')
    })

    test('restores the path that was left via BACK', () => {
      const { currentPath, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt/')
      navigate(PathNavigationDirection.BACK)
      expect(currentPath.value).toBe('/home/')

      expect(navigate(PathNavigationDirection.FORWARD)).toBe(true)
      expect(currentPath.value).toBe('/mnt/')
    })

    test('can redo multiple BACK calls in LIFO order', () => {
      const { currentPath, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt/')
      navigateTo('/mnt/data/')
      navigate(PathNavigationDirection.BACK)
      navigate(PathNavigationDirection.BACK)
      expect(currentPath.value).toBe('/home/')

      expect(navigate(PathNavigationDirection.FORWARD)).toBe(true)
      expect(currentPath.value).toBe('/mnt/')

      expect(navigate(PathNavigationDirection.FORWARD)).toBe(true)
      expect(currentPath.value).toBe('/mnt/data/')

      expect(navigate(PathNavigationDirection.FORWARD)).toBe(false)
      expect(currentPath.value).toBe('/mnt/data/')
    })

    test('allows going back again after going forward', () => {
      const { currentPath, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt/')
      navigate(PathNavigationDirection.BACK)
      navigate(PathNavigationDirection.FORWARD)
      expect(currentPath.value).toBe('/mnt/')

      expect(navigate(PathNavigationDirection.BACK)).toBe(true)
      expect(currentPath.value).toBe('/home/')
    })

    test('is cleared by navigating to a new path, so forward no longer applies', () => {
      const { currentPath, navigateTo, navigate, canNavigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt/')
      navigate(PathNavigationDirection.BACK)
      expect(canNavigate(PathNavigationDirection.FORWARD)).toBe(true)

      navigateTo('/var/')
      expect(canNavigate(PathNavigationDirection.FORWARD)).toBe(false)
      expect(navigate(PathNavigationDirection.FORWARD)).toBe(false)
      expect(currentPath.value).toBe('/var/')
    })

    test('is also cleared by UP, since it is a new navigation', () => {
      const { canNavigate, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/user/')
      navigateTo('/mnt/')
      navigate(PathNavigationDirection.BACK)
      expect(canNavigate(PathNavigationDirection.FORWARD)).toBe(true)

      navigate(PathNavigationDirection.UP)
      expect(canNavigate(PathNavigationDirection.FORWARD)).toBe(false)
    })
  })

  describe('canNavigate(PathNavigationDirection.FORWARD)', () => {
    test('is false initially', () => {
      const { canNavigate } = useServerPathVisualBrowserNavigation('/home/')
      expect(canNavigate(PathNavigationDirection.FORWARD)).toBe(false)
    })

    test('becomes true after BACK and false again once exhausted', () => {
      const { canNavigate, navigateTo, navigate } = useServerPathVisualBrowserNavigation('/home/')
      navigateTo('/mnt/')
      expect(canNavigate(PathNavigationDirection.FORWARD)).toBe(false)

      navigate(PathNavigationDirection.BACK)
      expect(canNavigate(PathNavigationDirection.FORWARD)).toBe(true)

      navigate(PathNavigationDirection.FORWARD)
      expect(canNavigate(PathNavigationDirection.FORWARD)).toBe(false)
    })
  })

  describe('navigate(PathNavigationDirection.ROOT)', () => {
    test('moves to the default root', () => {
      const { currentPath, navigate } = useServerPathVisualBrowserNavigation('/home/user/')
      expect(navigate(PathNavigationDirection.ROOT)).toBe(true)
      expect(currentPath.value).toBe('/')
    })

    test('is a no-op when already at the default root', () => {
      const { currentPath, navigate } = useServerPathVisualBrowserNavigation('/')
      expect(navigate(PathNavigationDirection.ROOT)).toBe(false)
      expect(currentPath.value).toBe('/')
    })

    test('uses the given defaultRoot (e.g. a Windows drive root)', () => {
      const { currentPath, navigateTo, navigate } = useServerPathVisualBrowserNavigation('C:/', 'C:/')
      navigateTo('C:/Users/')
      expect(navigate(PathNavigationDirection.ROOT)).toBe(true)
      expect(currentPath.value).toBe('C:/')
    })
  })

  describe('canNavigate(PathNavigationDirection.ROOT)', () => {
    test('is false when already at the default root', () => {
      const { canNavigate } = useServerPathVisualBrowserNavigation('/')
      expect(canNavigate(PathNavigationDirection.ROOT)).toBe(false)
    })

    test('is true elsewhere, and updates reactively after navigating to root', () => {
      const { canNavigate, navigateTo } = useServerPathVisualBrowserNavigation('/home/')
      expect(canNavigate(PathNavigationDirection.ROOT)).toBe(true)
      navigateTo('/')
      expect(canNavigate(PathNavigationDirection.ROOT)).toBe(false)
    })
  })
})

describe('composables/useServerPathVisualBrowser', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAppStore().version = '5.0.0'
    getDirectoryContent.mockReset().mockResolvedValue([])
  })

  test('loads the initial directory on creation', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user'])

    const { entries, isLoading } = useBrowser('/home/')
    await vi.waitFor(() => expect(isLoading.value).toBe(false))

    expect(getDirectoryContent).toHaveBeenCalledWith('/home/', DirectoryContentMode.ONLY_DIRECTORIES)
    expect(entries.value).toEqual([{ name: 'user', type: 'dir' }])
  })

  test('opens inside the selected directory in directory mode, even without a trailing separator', async () => {
    const { currentPath, isLoading } = useBrowser('/downloads/media/Films')

    expect(currentPath.value).toBe('/downloads/media/Films/')
    await vi.waitFor(() => expect(isLoading.value).toBe(false))
    expect(getDirectoryContent).toHaveBeenCalledWith('/downloads/media/Films/', DirectoryContentMode.ONLY_DIRECTORIES)
  })

  test('opens the containing directory of the selected file in file mode', async () => {
    const { currentPath, isLoading } = useBrowser('/home/user/file.txt', PathSelectionMode.FILE)

    expect(currentPath.value).toBe('/home/user/')
    await vi.waitFor(() => expect(isLoading.value).toBe(false))
  })

  test('navigating fetches the new directory, reusing the shared fetcher through its load()', async () => {
    getDirectoryContent.mockResolvedValueOnce(['/home/user']).mockResolvedValueOnce(['/mnt/data'])

    const { entries, navigateTo, isLoading } = useBrowser('/home/')
    await vi.waitFor(() => expect(isLoading.value).toBe(false))

    navigateTo('/mnt/')
    await vi.waitFor(() => expect(isLoading.value).toBe(false))

    expect(getDirectoryContent).toHaveBeenCalledTimes(2)
    expect(entries.value).toEqual([{ name: 'data', type: 'dir' }])
  })

  describe('default root path by server platform', () => {
    test('defaults to / when the server platform is not windows', async () => {
      getDirectoryContent.mockResolvedValueOnce(['/home'])
      const { currentPath, isLoading } = useBrowser(undefined)
      expect(currentPath.value).toBe('/')
      await vi.waitFor(() => expect(isLoading.value).toBe(false))
    })

    test('defaults to C:\\ when the server platform is windows', async () => {
      useAppStore().buildInfo = { platform: 'windows', bitness: 64, boost: '', libtorrent: '', openssl: '', qt: '', zlib: '' }
      getDirectoryContent.mockResolvedValueOnce(['C:\\Users'])
      const { currentPath, isLoading } = useBrowser(undefined)
      expect(currentPath.value).toBe('C:\\')
      await vi.waitFor(() => expect(isLoading.value).toBe(false))
    })
  })

  test('typedPath starts out equal to currentPath', () => {
    const { currentPath, typedPath } = useBrowser('/home/user/')
    expect(typedPath.value).toBe(currentPath.value)
  })

  test('navigateTo also syncs typedPath to the new currentPath', async () => {
    const { currentPath, typedPath, navigateTo } = useBrowser('/home/')

    navigateTo('/mnt/data/')
    await nextTick()

    expect(currentPath.value).toBe('/mnt/data/')
    expect(typedPath.value).toBe('/mnt/data/')
  })

  test('navigate(UP/BACK/FORWARD) also syncs typedPath', async () => {
    const { currentPath, typedPath, navigateTo, navigate } = useBrowser('/home/user/')

    navigate(PathNavigationDirection.UP)
    await nextTick()
    expect(currentPath.value).toBe('/home/')
    expect(typedPath.value).toBe('/home/')

    navigateTo('/mnt/')
    await nextTick()
    navigate(PathNavigationDirection.BACK)
    await nextTick()
    expect(currentPath.value).toBe('/home/')
    expect(typedPath.value).toBe('/home/')

    navigate(PathNavigationDirection.FORWARD)
    await nextTick()
    expect(currentPath.value).toBe('/mnt/')
    expect(typedPath.value).toBe('/mnt/')
  })

  test('typing a path navigates to its nearest containing directory, without typedPath being overwritten', async () => {
    vi.useFakeTimers()
    const { currentPath, typedPath } = useBrowser('/home/')

    typedPath.value = '/mnt/data'
    await vi.advanceTimersByTimeAsync(500)

    expect(currentPath.value).toBe('/mnt/')
    expect(typedPath.value).toBe('/mnt/data')
    vi.useRealTimers()
  })

  test('typing within the same directory does not trigger repeated navigation', async () => {
    const { currentPath, typedPath } = useBrowser('/home/')
    getDirectoryContent.mockClear()

    typedPath.value = '/home/us'
    typedPath.value = '/home/user'
    await nextTick()

    expect(currentPath.value).toBe('/home/')
    expect(getDirectoryContent).not.toHaveBeenCalled()
  })

  test('typing back into the current directory cancels the pending navigation', async () => {
    vi.useFakeTimers()
    const { currentPath, typedPath } = useBrowser('/home/')

    typedPath.value = '/mnt/data' // parent `/mnt/` is queued
    await nextTick()
    typedPath.value = '/home/' // restored before the debounce elapses
    await nextTick()
    await vi.advanceTimersByTimeAsync(500)

    expect(currentPath.value).toBe('/home/')
    vi.useRealTimers()
  })

  test('an explicit navigation cancels the pending navigation from typing', async () => {
    vi.useFakeTimers()
    const { currentPath, typedPath, navigateTo } = useBrowser('/home/')

    typedPath.value = '/mnt/x' // parent `/mnt/` is queued
    await nextTick()
    navigateTo('/home/sub/')
    await vi.advanceTimersByTimeAsync(500)

    expect(currentPath.value).toBe('/home/sub/')
    vi.useRealTimers()
  })

  test('Back cancels the pending navigation from typing', async () => {
    vi.useFakeTimers()
    const { currentPath, typedPath, navigateTo, navigate } = useBrowser('/home/')
    navigateTo('/home/sub/')

    typedPath.value = '/mnt/x' // parent `/mnt/` is queued
    await nextTick()
    navigate(PathNavigationDirection.BACK)
    await vi.advanceTimersByTimeAsync(500)

    expect(currentPath.value).toBe('/home/')
    vi.useRealTimers()
  })

  test('submitTypedPath navigates to the trimmed typed value and syncs typedPath', async () => {
    const { currentPath, typedPath, submitTypedPath } = useBrowser('/home/')

    typedPath.value = '  /mnt/data/  '
    submitTypedPath()
    await nextTick()

    expect(currentPath.value).toBe('/mnt/data/')
    expect(typedPath.value).toBe('/mnt/data/')
  })

  test('submitTypedPath on a non-existent path navigates to its nearest directory, without a fabricated trailing separator on the typed segment', async () => {
    const { currentPath, typedPath, submitTypedPath } = useBrowser('/home/')

    typedPath.value = '/home/no'
    submitTypedPath()
    await nextTick()

    expect(currentPath.value).toBe('/home/')
    expect(typedPath.value).toBe('/home/')
  })

  test('submitTypedPath on the current directory (already trailing-separated) is a no-op', async () => {
    const { currentPath, typedPath, submitTypedPath } = useBrowser('/home/')

    typedPath.value = '/home/'
    submitTypedPath()
    await nextTick()

    expect(currentPath.value).toBe('/home/')
    expect(typedPath.value).toBe('/home/')
  })
})
