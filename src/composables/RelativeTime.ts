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
  return computed(() => {
    // The shared clock only decides when to recompute. The text itself is formatted against the current time, because the clock can be up to
    // a refresh interval old: a timestamp that arrived after its last tick would otherwise be in the future and read as "in 2 seconds".
    void now.value
    return dayjs(toValue(timestamp) * 1000).from(Date.now())
  })
}
