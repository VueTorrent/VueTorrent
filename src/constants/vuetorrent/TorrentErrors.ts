type Translate = (key: string) => string

/** Selected error messages thrown by libtorrent. They are never localized by libtorrent. */
const LIBTORRENT_ERROR_KEYS: Record<string, string> = {
  'invalid metadata received from swarm': 'torrent.error.invalid_metadata_received_from_swarm',
  'torrent already exists in session': 'torrent.error.torrent_already_exists_in_session',
  'out of memory': 'torrent.error.out_of_memory',
  'a piece layer is invalid': 'torrent.error.a_piece_layer_is_invalid',
  'v1 and v2 hashes do not describe the same data': 'torrent.error.v1_and_v2_hashes_do_not_describe_the_same_data',
}

/** @since WebAPI >= v2.17.0 */
export function translateTorrentError(error: string, t: Translate) {
  return Object.hasOwn(LIBTORRENT_ERROR_KEYS, error) ? t(LIBTORRENT_ERROR_KEYS[error]) : error
}
