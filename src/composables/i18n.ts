import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { emojiStateMap, TorrentState, TrackerSpecialFilter } from '@/constants/vuetorrent'
import { getTorrentStateValue } from '@/helpers'
import { useVueTorrentStore } from '@/stores'

/** Selected error messages thrown by libtorrent. They are never localized by libtorrent. */
const LIBTORRENT_ERROR_KEYS: Record<string, string> = {
  'invalid metadata received from swarm': 'torrent.error.invalid_metadata_received_from_swarm',
  'torrent already exists in session': 'torrent.error.torrent_already_exists_in_session',
  'out of memory': 'torrent.error.out_of_memory',
  'a piece layer is invalid': 'torrent.error.a_piece_layer_is_invalid',
  'v1 and v2 hashes do not describe the same data': 'torrent.error.v1_and_v2_hashes_do_not_describe_the_same_data',
}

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
    // Only libtorrent's errors are translated. OS and qBittorrent already translate on their own.
    return Object.hasOwn(LIBTORRENT_ERROR_KEYS, error) ? i18n.t(LIBTORRENT_ERROR_KEYS[error]) : error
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
