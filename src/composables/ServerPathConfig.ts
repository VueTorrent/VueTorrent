import { computed } from 'vue'
import { driveRoot } from '@/helpers'
import { useAppStore, usePreferenceStore } from '@/stores'

const FALLBACK_WINDOWS_DRIVE = 'C:'

export function useServerPathConfig() {
  const appStore = useAppStore()
  const preferenceStore = usePreferenceStore()
  const isWindows = computed(() => appStore.buildInfo?.platform === 'windows')
  const separator = computed<'/' | '\\'>(() => (isWindows.value ? '\\' : '/'))
  const defaultRoot = computed(() => {
    if (!isWindows.value) return separator.value

    // Guess the Windows drive from already existing paths in the preferences.
    const preferences = preferenceStore.preferences
    const knownPath = preferences?.save_path || preferences?.temp_path || preferences?.export_dir
    const drive = knownPath ? driveRoot(knownPath, separator.value) : null
    return drive ?? `${FALLBACK_WINDOWS_DRIVE}${separator.value}`
  })
  return { isWindows, separator, defaultRoot }
}
