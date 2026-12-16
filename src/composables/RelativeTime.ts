import { createSharedComposable, useIntervalFn } from '@vueuse/core'
import { computed, MaybeRefOrGetter, shallowRef, toValue } from 'vue'
import dayjs from '@/plugins/dayjs'

const REFRESH_INTERVAL_MS = 5000

/** A single clock shared by every consumer, started with the first one and stopped with the last one. */
const useSharedNow = createSharedComposable(() => {
  const now = shallowRef(Date.now())
  useIntervalFn(() => {
    now.value = Date.now()
  }, REFRESH_INTERVAL_MS)
  return now
})

/**
 * Human-readable "x ago" text for a unix timestamp (in seconds), refreshed on a shared clock.
 *
 * Dashboard rows only re-render when their torrent changes, so they can't rely on the poll to keep this text fresh.
 */
export function useRelativeTime(timestamp: MaybeRefOrGetter<number>) {
  const now = useSharedNow()
  return computed(() => dayjs(toValue(timestamp) * 1000).from(now.value))
}
