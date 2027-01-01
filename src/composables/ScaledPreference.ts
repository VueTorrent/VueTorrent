import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { usePreferenceStore } from '@/stores'

const KIB = 1024
const MIB = 1024 * KIB

/** Preferences qBittorrent expects in bytes but the settings UI edits in a larger unit. */
const BYTES_PER_UNIT = {
  alt_dl_limit: KIB,
  alt_up_limit: KIB,
  disk_queue_size: KIB,
  dl_limit: KIB,
  socket_receive_buffer_size: KIB,
  socket_send_buffer_size: KIB,
  torrent_file_size_limit: MIB,
  up_limit: KIB,
} as const

/** The drafted value of a byte preference, read and written in its display unit. */
export function useScaledPreference(key: keyof typeof BYTES_PER_UNIT) {
  const { draft } = storeToRefs(usePreferenceStore())
  const bytesPerUnit = BYTES_PER_UNIT[key]

  return computed({
    get: () => draft.value![key] / bytesPerUnit,
    set: (value: number) => (draft.value![key] = value * bytesPerUnit),
  })
}
