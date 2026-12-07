import { MaybeRefOrGetter, Ref, ref, toValue } from 'vue'
import { DirectoryContentMode } from '@/constants/qbit'
import { PathSelectionMode } from '@/constants/vuetorrent'
import { basename } from '@/helpers'
import qbit from '@/services/qbit'
import { useAppStore } from '@/stores'

interface BaseFsEntry {
  /** name of the file system entry, without parent path */
  name: string
}

export interface FsDirEntry extends BaseFsEntry {
  type: 'dir'
}

export interface FsFileEntry extends BaseFsEntry {
  type: 'file'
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
  path: Ref<string | undefined>
  entries: Ref<FsEntry[]>
  isLoading: Ref<boolean>
  error: Ref<ServerDirectoryFetcherError | null>
  load: (path: string) => Promise<void>
  reset: () => void
}

export function useServerDirectoryFetcher(selectionMode: MaybeRefOrGetter<PathSelectionMode>): ServerDirectoryFetcher {
  const appStore = useAppStore()
  const path = ref<string>()
  const entries = ref<FsEntry[]>([])
  const isLoading = ref(false)
  const error = ref<ServerDirectoryFetcherError | null>(null)
  let requestVersion = 0

  async function load(newPath: string) {
    if (newPath === path.value) return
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
      const result = await fetchDirectoryContent(newPath, mode)
      if (!isCurrent()) return

      if (result === null) {
        entries.value = []
        error.value = 'not-found'
      } else {
        entries.value = result
      }
    } catch {
      if (isCurrent()) {
        console.warn('Failed to fetch directory content:', error)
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

  return { path, entries, isLoading, error, load, reset }
}

function synthesizeEntries(paths: string[] | null, type: FsEntry['type']): FsEntry[] | null {
  if (paths === null) return null
  return paths.map(path => ({ name: basename(path), type }))
}

/** Lists the contents of a server directory. Uses one or two `getDirectoryContent` calls. */
async function fetchDirectoryContent(dirPath: string, mode: DirectoryContentMode): Promise<FsEntry[] | null> {
  switch (mode) {
    case DirectoryContentMode.ONLY_DIRECTORIES: {
      const dirs = await qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_DIRECTORIES)
      return synthesizeEntries(dirs, 'dir')
    }
    case DirectoryContentMode.ONLY_FILES: {
      const files = await qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_FILES)
      return synthesizeEntries(files, 'file')
    }
    case DirectoryContentMode.ALL: {
      const [dirs, files] = await Promise.all([
        qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_DIRECTORIES),
        qbit.getDirectoryContent(dirPath, DirectoryContentMode.ONLY_FILES),
      ])
      const dirEntries = synthesizeEntries(dirs, 'dir')
      const fileEntries = synthesizeEntries(files, 'file')
      if (dirEntries === null || fileEntries === null) return null
      return [...dirEntries, ...fileEntries]
    }
  }
}
