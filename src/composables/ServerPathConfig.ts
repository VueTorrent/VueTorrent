import { computed } from 'vue'
import { useAppStore } from '@/stores'

// TODO: a way to guess/detect the drive letter
const DEFAULT_WINDOWS_DRIVE = 'C:'

export function useServerPathConfig() {
  const appStore = useAppStore()
  const isWindows = computed(() => appStore.buildInfo?.platform === 'windows')
  const separator = computed<'/' | '\\'>(() => (isWindows.value ? '\\' : '/'))
  const defaultRoot = computed(() => (isWindows.value ? `${DEFAULT_WINDOWS_DRIVE}${separator.value}` : separator.value))
  return { separator, defaultRoot }
}
