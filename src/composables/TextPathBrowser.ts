import { useDebounceFn } from '@vueuse/core'
import { MaybeRefOrGetter, ref, toValue } from 'vue'
import { DirectoryContentMode } from '@/constants/qbit'
import { PathSelectionMode } from '@/constants/vuetorrent'
import { nearestDirectory, stripTrailingSeparator } from '@/helpers'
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
  const directories = ref<Set<string>>(new Set())
  const files = ref<string[]>([])
  const isFetchingServerItems = ref(false)
  let lastFetchedDirPath: string | undefined

  function resetState() {
    directories.value = new Set()
    files.value = []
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
            files.value = result.files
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
            directories.value = new Set(directoryContent)
            files.value = []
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
    directories,
    files,
    isFetchingServerItems,
    updateDirContent,
    updateDirContentNow,
    confirmSelection,
  }
}

/** Merge paths with/without trailing separators (e.g. `/home` and `/home/` are the same). */
function mergePaths(items: readonly string[]): string[] {
  const itemsByKey = new Map<string, string>()
  for (const item of items) {
    const key = stripTrailingSeparator(item)
    const preferred = itemsByKey.get(key)
    const itemHasNoTrailingSeparator = item === key
    if (preferred === undefined || (preferred !== key && itemHasNoTrailingSeparator)) {
      itemsByKey.set(key, item)
    }
  }
  return [...itemsByKey.values()]
}

/** Builds the sorted suggestion list for `ServerPathField`. */
export function sortPathSuggestions(modelValue: string, directories: ReadonlySet<string>, files: readonly string[], historyItems: readonly string[]): string[] {
  const query = modelValue.toLocaleLowerCase()
  const currentDir = stripTrailingSeparator(nearestDirectory(modelValue))
  function isVisible(item: string): boolean {
    if (!query) return true

    // Hide current directory from suggestions
    if (stripTrailingSeparator(item) === currentDir) return false

    return item.toLocaleLowerCase().includes(query)
  }

  // Build server items.
  const serverDirs = [...directories].filter(isVisible).sort((a, b) => a.localeCompare(b))
  const serverFiles = files.filter(isVisible)
  const serverPaths = new Set([...directories, ...files])

  // Deduplicate history items.
  const history = mergePaths(historyItems)
    .filter(item => isVisible(item))
    .filter(item => !serverPaths.has(stripTrailingSeparator(item)))

  // Bucket history items under server directories.
  function isNestedUnder(item: string, dir: string): boolean {
    const strippedItem = stripTrailingSeparator(item)
    return strippedItem.startsWith(dir + '/') || strippedItem.startsWith(dir + '\\')
  }
  const nestedUnder = new Map<string, string[]>()
  const leftover: string[] = serverFiles
  for (const item of history) {
    // `serverDirs` are siblings from a single directory listing, so at most one can match.
    const parent = serverDirs.find(dir => isNestedUnder(item, dir))

    if (!parent) {
      leftover.push(item)
      continue
    }

    // Nest the current history item under the nearest server directory.
    const siblings = nestedUnder.get(parent)
    if (siblings) siblings.push(item)
    else nestedUnder.set(parent, [item])
  }

  function comparePaths(a: string, b: string): number {
    return stripTrailingSeparator(a).localeCompare(stripTrailingSeparator(b))
  }
  const grouped = serverDirs.flatMap(dir => [dir, ...(nestedUnder.get(dir) ?? []).sort(comparePaths)])
  const ungrouped = leftover.sort(comparePaths)
  return [...grouped, ...ungrouped]
}
