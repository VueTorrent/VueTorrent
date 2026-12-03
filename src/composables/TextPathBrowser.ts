import { useDebounceFn } from '@vueuse/core'
import { MaybeRefOrGetter, ref, toValue } from 'vue'
import { DirectoryContentMode } from '@/constants/qbit'
import { PathSelectionMode } from '@/constants/vuetorrent'
import { nearestDirectory } from '@/helpers'
import qbit from '@/services/qbit'
import { useAppStore } from '@/stores'

// getDirectoryContent returns a mixed array of files and directories together.
// Using `withMetadata` is only available on qBittorrent 5.2+
async function fetchDirectoriesAndFiles(dirPath: string): Promise<{ directories: string[]; files: string[] } | null> {
  const [directories, files] = await Promise.all([
    qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_DIRECTORIES),
    qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_FILES),
  ])
  if (directories === null || files === null) return null
  return { directories, files }
}

export function useTextPathBrowser(selectionMode: MaybeRefOrGetter<PathSelectionMode>) {
  const serverItems = ref<string[]>([])
  const directories = ref<Set<string>>(new Set())
  const isFetchingServerItems = ref(false)
  let lastFetchedDirPath: string | undefined

  function resetState() {
    serverItems.value = []
    directories.value = new Set()
    isFetchingServerItems.value = false
    lastFetchedDirPath = undefined
  }

  const appStore = useAppStore()

  async function fetchDirContent(rawQuery: string) {
    if (!appStore.usesQbit5) {
      resetState()
      return
    }

    // Typing `/home/use` should still fetch content for `/home/`.
    // Typing `/home/user/` should fetch content for `/home/user/`.
    const dirPath = nearestDirectory(rawQuery)

    if (!dirPath) {
      resetState()
      return
    }

    // Skip fetches when edits stay within the same last segment (which resolves to
    // the same directory), e.g. `/home/us` and `/home/use` are both within `/home/`.
    if (dirPath === lastFetchedDirPath) return
    lastFetchedDirPath = dirPath

    // For out-of-order requests.
    function isCurrent() {
      return dirPath === lastFetchedDirPath
    }

    isFetchingServerItems.value = true
    try {
      switch (toValue(selectionMode)) {
        case PathSelectionMode.FILE:
        case PathSelectionMode.ANY: {
          // Selecting a file still requires browsing through directories to reach it.
          const result = await fetchDirectoriesAndFiles(dirPath)
          if (!isCurrent()) return

          if (result === null) {
            resetState()
          } else {
            directories.value = new Set(result.directories)
            serverItems.value = [...result.directories, ...result.files]
          }
          break
        }

        case PathSelectionMode.DIRECTORY: {
          // Every returned item is already known to be a directory.
          const directoryContent = await qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_DIRECTORIES)
          if (!isCurrent()) return

          if (directoryContent === null) {
            resetState()
          } else {
            serverItems.value = directoryContent ?? []
            directories.value = new Set(serverItems.value)
          }
          break
        }
      }
    } catch (error) {
      console.warn('Failed to fetch directory content:', error)
      if (isCurrent()) resetState()
    } finally {
      if (isCurrent()) isFetchingServerItems.value = false
    }
  }

  // Debounce only for typing.
  const updateDirContent = useDebounceFn(fetchDirContent, 500)

  // Explicitely selecting a suggestion shouldn't use the debounce.
  function updateDirContentNow(rawQuery: string) {
    if (nearestDirectory(rawQuery) === lastFetchedDirPath) return

    updateDirContent.cancel()
    return fetchDirContent(rawQuery)
  }

  function confirmSelection(value: string): string {
    const alreadyEndsWithSeparator = value.endsWith('/') || value.endsWith('\\')
    if (alreadyEndsWithSeparator) return value

    if (!directories.value.has(value)) return value

    // When a suggestion from `v-combobox` is selected (click/Enter) and it's a
    // directory, the user wants to browse into it -- make it into a directory
    // by adding a trailing separator.
    const separator = value.includes('\\') && !value.includes('/') ? '\\' : '/'
    return value + separator
  }

  return {
    serverItems,
    directories,
    isFetchingServerItems,
    updateDirContent,
    updateDirContentNow,
    confirmSelection,
  }
}
