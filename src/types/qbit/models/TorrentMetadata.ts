export interface TorrentMetadataFile {
  /** File path (relative to the torrent root) */
  path: string
  /** File size in bytes */
  length: number
  /** File priority (only present when a filename filter is applied) */
  priority?: number
}

export interface TorrentMetadataInfo {
  /** List of files in the torrent (multi-file torrents) */
  files?: TorrentMetadataFile[]
  /** Total size in bytes (single-file torrents) */
  length?: number
  /** Torrent name */
  name: string
  /** Piece length in bytes */
  piece_length?: number
  /** Number of pieces */
  pieces_num?: number
  /** Whether the torrent is private */
  private?: boolean
}

export interface TorrentMetadataTracker {
  /** Tracker URL */
  url: string
  /** Tracker tier */
  tier: number
}

export default interface TorrentMetadata {
  /** v1 infohash (empty for v2-only torrents) */
  infohash_v1?: string
  /** v2 infohash (empty for v1-only torrents) */
  infohash_v2?: string
  /** Torrent hash, as returned by qBittorrent */
  hash?: string
  /** Torrent id (infohash) */
  id?: string
  /** Torrent info */
  info: TorrentMetadataInfo
  /** Trackers */
  trackers?: TorrentMetadataTracker[]
  /** Web seeds */
  webseeds?: string[]
  /** Created by */
  created_by?: string
  /** Creation date (unix timestamp), -1 when the torrent has none */
  creation_date?: number
  /** Comment */
  comment?: string
}
