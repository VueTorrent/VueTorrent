import { useDebounceFn } from '@vueuse/core'
import { computed } from 'vue'
import { ServerDirectoryFetcher, isDirEntry, isFileEntry } from './ServerDirectoryFetcher'
import { useServerPathConfig } from './ServerPathConfig'
import { basename, comparators, hasTrailingSeparator, joinPath, nearestDirectory, normalize, stripTrailingSeparator } from '@/helpers'

export function useServerPathTextBrowser(fetcher: ServerDirectoryFetcher) {
  const { path, entries, isLoading, load, reset } = fetcher
  const { isWindows, separator } = useServerPathConfig()

  const directories = computed(() => {
    if (path.value === undefined) return new Set<string>()
    return new Set(entries.value.filter(isDirEntry).map(e => joinPath(path.value!, e.name, separator.value)))
  })
  const files = computed(() => {
    if (path.value === undefined) return []
    return entries.value.filter(isFileEntry).map(e => joinPath(path.value!, e.name, separator.value))
  })

  function fetchDirContent(rawQuery: string) {
    // Skip fetches when edits stay within the same last segment (which resolves to
    // the same directory), e.g. `/home/us` and `/home/use` are both within `/home/`.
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
    if (hasTrailingSeparator(value)) return value

    if (!directories.value.has(value)) return value

    // When a suggestion from `v-combobox` is selected (click/Enter) and it's a
    // directory, the user wants to browse into it -- make it into a directory
    // by adding a trailing separator.
    return value + separator.value
  }

  return {
    isWindows,
    path,
    directories,
    files,
    isLoading,
    updateDirContent,
    updateDirContentNow,
    confirmSelection,
  }
}

export type UseServerPathTextBrowserReturn = ReturnType<typeof useServerPathTextBrowser>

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

/** Whether every word of the query is in the name, in any order. */
function matchesName(name: string, query: string): boolean {
  const haystack = normalize(name)
  const needle = normalize(query)
  const words = needle.split(/[\s._-]+/).filter(Boolean)

  // A query made only of separators is searched for literally.
  if (words.length === 0) return haystack.includes(needle)

  return words.every(word => haystack.includes(word))
}

/** Builds the sorted suggestion list for `ServerPathField`. */
export function sortPathSuggestions(
  modelValue: string,
  directories: ReadonlySet<string>,
  files: readonly string[],
  historyItems: readonly string[],
  isWindows: boolean = false
): string[] {
  const folder = nearestDirectory(modelValue)
  const query = modelValue.slice(folder.length)
  const currentDir = stripTrailingSeparator(folder)
  function isVisible(item: string): boolean {
    if (!modelValue) return true

    const path = stripTrailingSeparator(item)

    // Hide current directory from suggestions.
    if (path === currentDir) return false

    // A backslash can be part of a file name outside of Windows.
    const name = isWindows ? basename(path) : path.slice(path.lastIndexOf('/') + 1)
    return matchesName(name, query)
  }

  // Server items are listed from the typed folder, but history items can come from anywhere.
  function unify(path: string): string {
    return isWindows ? path.replace(/\\/g, '/').toLocaleLowerCase() : path
  }
  const unifiedFolder = unify(folder)
  function isInFolder(item: string): boolean {
    return unify(item).startsWith(unifiedFolder)
  }

  // Build server items.
  const serverDirs = [...directories].filter(isVisible).sort(comparators.textWithNumbers.asc)
  const serverFiles = files.filter(isVisible)
  const serverPaths = new Set([...directories, ...files])

  // Deduplicate history items.
  const history = mergePaths(historyItems)
    .filter(item => isInFolder(item) && isVisible(item))
    .filter(item => !serverPaths.has(stripTrailingSeparator(item)))

  // Bucket history items under server directories.
  function isNestedUnder(item: string, dir: string): boolean {
    const strippedItem = stripTrailingSeparator(item)
    return strippedItem.startsWith(dir + '/') || strippedItem.startsWith(dir + '\\')
  }
  const nestedUnder = new Map<string, string[]>()
  const leftover: string[] = serverFiles
  for (const item of history) {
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
    return comparators.textWithNumbers.asc(stripTrailingSeparator(a), stripTrailingSeparator(b))
  }
  const grouped = serverDirs.flatMap(dir => [dir, ...(nestedUnder.get(dir) ?? []).sort(comparePaths)])
  const ungrouped = leftover.sort(comparePaths)
  return [...grouped, ...ungrouped]
}
