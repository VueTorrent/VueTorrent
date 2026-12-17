import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { emojiStateMap, TorrentState, TrackerSpecialFilter, translateTorrentError } from '@/constants/vuetorrent'
import { getTorrentStateValue } from '@/helpers'
import { useVueTorrentStore } from '@/stores'

export function useI18nUtils() {
  const i18n = useI18n()
  const { useEmojiState } = storeToRefs(useVueTorrentStore())

  function getTorrentStateString(state: TorrentState) {
    const stateString = i18n.t(`torrent.state.${getTorrentStateValue(state)}`)
    if (useEmojiState.value) {
      return [emojiStateMap[state], stateString].join(' ')
    } else {
      return stateString
    }
  }

  /** @since WebAPI >= v2.17.0 */
  function getTorrentErrorString(error?: string) {
    if (!error) return ''
    return translateTorrentError(error, key => i18n.t(key))
  }

  function getTrackerFilterLabel(tracker: string | TrackerSpecialFilter) {
    switch (tracker) {
      case TrackerSpecialFilter.UNTRACKED:
        return i18n.t('navbar.side.filters.tracker.empty')
      case TrackerSpecialFilter.NOT_WORKING:
        return i18n.t('navbar.side.filters.tracker.not_working')
      case TrackerSpecialFilter.TRACKER_ERROR:
        return i18n.t('navbar.side.filters.tracker.tracker_error')
      case TrackerSpecialFilter.ANNOUNCE_ERROR:
        return i18n.t('navbar.side.filters.tracker.announce_error')
      case TrackerSpecialFilter.TRACKER_WARNING:
        return i18n.t('navbar.side.filters.tracker.tracker_warning')
      default:
        return tracker
    }
  }

  return {
    ...i18n,
    getTorrentErrorString,
    getTorrentStateString,
    getTrackerFilterLabel,
  }
}
