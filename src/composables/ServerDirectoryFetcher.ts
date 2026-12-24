import { MaybeRefOrGetter, Ref, ref, toValue } from 'vue'
import { DirectoryContentMode } from '@/constants/qbit'
import { PathSelectionMode } from '@/constants/vuetorrent'
import { basename } from '@/helpers'
import qbit from '@/services/qbit'
import { useAppStore } from '@/stores'
import { FsObject } from '@/types/qbit/models'

interface BaseFsEntry {
  /** name of the file system entry, without parent path */
  name: string

  /**
   * File system entry's creation date, in seconds from epoch.
   * Unavailable on qBittorrent < 5.2.0.
   */
  creation_date?: number

  /**
   * File system entry's last access date, in seconds from epoch.
   * Unavailable on qBittorrent < 5.2.0.
   */
  last_access_date?: number

  /**
   * File system entry's last modification date, in seconds from epoch
   * Unavailable on qBittorrent < 5.2.0.
   */
  last_modification_date?: number
}

export interface FsDirEntry extends BaseFsEntry {
  type: 'dir'
}

export interface FsFileEntry extends BaseFsEntry {
  type: 'file'
  /**
   * File size, in bytes.
   * Unavailable on qBittorrent < 5.2.0.
   */
  size?: number
}

export type FsEntry = FsFileEntry | FsDirEntry

export function isFileEntry(entry: FsEntry): entry is FsFileEntry {
  return entry.type === 'file'
}

export function isDirEntry(entry: FsEntry): entry is FsDirEntry {
  return entry.type === 'dir'
}

export type ServerDirectoryFetcherError = 'unsupported-version' | 'not-found' | 'unknown'

export interface ServerDirectoryFetcher {
  selectionMode: PathSelectionMode
  path: Ref<string | undefined>
  entries: Ref<FsEntry[]>
  isLoading: Ref<boolean>
  error: Ref<ServerDirectoryFetcherError | null>
  load: (path: string) => Promise<void>
  reset: () => void
}

export function useServerDirectoryFetcher(selectionMode: MaybeRefOrGetter<PathSelectionMode>, withMetadata: MaybeRefOrGetter<boolean> = false): ServerDirectoryFetcher {
  const appStore = useAppStore()
  const path = ref<string>()
  const entries = ref<FsEntry[]>([])
  const isLoading = ref(false)
  const error = ref<ServerDirectoryFetcherError | null>(null)
  let requestVersion = 0

  async function load(newPath: string) {
    if (newPath === path.value && !error.value) return
    path.value = newPath
    entries.value = []

    if (!appStore.usesQbit5) {
      entries.value = []
      error.value = 'unsupported-version'
      return
    }

    // For out-of-order responses.
    const version = ++requestVersion
    function isCurrent() {
      return version === requestVersion
    }

    isLoading.value = true
    error.value = null
    try {
      // Selecting a file still requires browsing through directories to reach it.
      const mode = toValue(selectionMode) === PathSelectionMode.DIRECTORY ? DirectoryContentMode.ONLY_DIRECTORIES : DirectoryContentMode.ALL
      const result = await fetchDirectoryContent(newPath, mode, toValue(withMetadata))
      if (!isCurrent()) return

      if (result === null) {
        entries.value = []
        error.value = 'not-found'
      } else {
        entries.value = result
      }
    } catch (err) {
      if (isCurrent()) {
        console.warn('Failed to fetch directory content:', err)
        entries.value = []
        error.value = 'unknown'
      }
    } finally {
      if (isCurrent()) isLoading.value = false
    }
  }

  function reset() {
    path.value = undefined
    entries.value = []
    error.value = null
    isLoading.value = false
    requestVersion++
  }

  return {
    get selectionMode() {
      return toValue(selectionMode)
    },
    path,
    entries,
    isLoading,
    error,
    load,
    reset,
  }
}

function synthesizeEntries(paths: string[] | null, type: FsEntry['type']): FsEntry[] | null {
  if (paths === null) return null
  return paths.map(path => ({ name: basename(path), type }))
}

/**
 * Lists the contents of a server directory. Uses one or two `getDirectoryContent` calls.
 *
 * | Server version  | `includeMetadata: true` | `includeMetadata: false` |
 * | --------------- | ----------------------- | ------------------------ |
 * | >= 5.2.0        | metadata included *     | metadata omitted         |
 * | 5.0.0 - 5.1.x   | throws                  | metadata omitted         |
 * | < 5.0.0         | throws                  | throws                   |
 *
 * *the returned object satisfies `FsEntry[]`.
 *
 * @readonly `null` on error (e.g. directory doesn't exist)
 * @throws if the server doesn't support the requested functionality, see the table above.
 */
async function fetchDirectoryContent(dirPath: string, mode: DirectoryContentMode, includeMetadata: boolean): Promise<FsEntry[] | null> {
  const appStore = useAppStore()

  if (!appStore.usesQbit5) {
    throw new Error('fetchDirectoryContent requires qBittorrent >= 5.0.0')
  }

  if (includeMetadata) {
    if (!appStore.usesQbit52) {
      throw new Error('includeMetadata requires qBittorrent >= 5.2.0')
    }

    const result = await qbit.getDirectoryContent(dirPath, mode, true)
    return result as FsObject[] | null
  }

  switch (mode) {
    case DirectoryContentMode.ONLY_DIRECTORIES: {
      const dirs = await qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_DIRECTORIES)
      return synthesizeEntries(dirs as string[] | null, 'dir')
    }
    case DirectoryContentMode.ONLY_FILES: {
      const files = await qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_FILES)
      return synthesizeEntries(files as string[] | null, 'file')
    }
    case DirectoryContentMode.ALL: {
      const [dirs, files] = await Promise.all([
        qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_DIRECTORIES),
        qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_FILES),
      ])
      const dirEntries = synthesizeEntries(dirs as string[] | null, 'dir')
      const fileEntries = synthesizeEntries(files as string[] | null, 'file')
      if (dirEntries === null || fileEntries === null) return null
      return [...dirEntries, ...fileEntries]
    }
  }
}
