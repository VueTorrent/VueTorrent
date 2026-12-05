import { MaybeRefOrGetter, Ref, ref, toValue } from 'vue'
import { fetchDirectoryContent, FsEntry } from './ServerPathBrowser'
import { DirectoryContentMode } from '@/constants/qbit'
import { PathSelectionMode } from '@/constants/vuetorrent'
import { useAppStore } from '@/stores'

export type DirectoryContentLoaderError = 'unsupported-version' | 'not-found' | 'unknown'

export interface DirectoryContentLoader {
  path: Ref<string | undefined>
  entries: Ref<FsEntry[]>
  isLoading: Ref<boolean>
  error: Ref<DirectoryContentLoaderError | null>
  load: (path: string) => Promise<void>
  reset: () => void
}

export function useDirectoryContentLoader(selectionMode: MaybeRefOrGetter<PathSelectionMode>): DirectoryContentLoader {
  const appStore = useAppStore()
  const path = ref<string>()
  const entries = ref<FsEntry[]>([])
  const isLoading = ref(false)
  const error = ref<DirectoryContentLoaderError | null>(null)
  let requestVersion = 0

  async function load(newPath: string) {
    // Skip fetches when edits stay within the same last segment (which resolves to
    // the same directory), e.g. `/home/us` and `/home/use` are both within `/home/`.
    if (newPath === path.value) return
    path.value = newPath

    if (!appStore.usesQbit5) {
      entries.value = []
      error.value = 'unsupported-version'
      return
    }

    // For out-of-order requests.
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
      if (!isCurrent()) return // a newer request superseded this one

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
