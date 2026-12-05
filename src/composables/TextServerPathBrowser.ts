import { useDebounceFn } from '@vueuse/core'
import { computed } from 'vue'
import { DirectoryContentLoader } from './DirectoryContentLoader'
import { isDirEntry, isFileEntry } from './ServerPathBrowser'
import { joinPath, nearestDirectory, stripTrailingSeparator } from '@/helpers'

export function useTextServerPathBrowser(loader: DirectoryContentLoader) {
  const { path, entries, isLoading, load, reset } = loader

  const directories = computed(() => {
    if (path.value === undefined) return new Set<string>()
    return new Set(entries.value.filter(isDirEntry).map(e => joinPath(path.value!, e.name)))
  })
  const files = computed(() => {
    if (path.value === undefined) return []
    return entries.value.filter(isFileEntry).map(e => joinPath(path.value!, e.name))
  })

  function fetchDirContent(rawQuery: string) {
    // Typing `/home/use` should still fetch content for `/home/`.
    // Typing `/home/user/` should fetch content for `/home/user/`.
    const dirPath = nearestDirectory(rawQuery)

    if (!dirPath) {
      reset()
      return
    }

    return load(dirPath)
  }

  // Debounce only for typing.
  const updateDirContent = useDebounceFn(fetchDirContent, 500)

  // Explicitely selecting a suggestion shouldn't use the debounce.
  function updateDirContentNow(rawQuery: string) {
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
    isLoading,
    updateDirContent,
    updateDirContentNow,
    confirmSelection,
  }
}

export type UseTextServerPathBrowserReturn = ReturnType<typeof useTextServerPathBrowser>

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
