import { TorrentCreatorTaskStatus, TorrentFormat } from '@/constants/qbit'

export default interface TorrentCreatorTask {
  /**
   * Torrent comment
   */
  comment?: string
  /** Task error message if failed */
  errorMessage?: string
  /**
   * Torrent format
   * Needs libtorrent2
   * @default HYBRID
   */
  format?: TorrentFormat
  /**
   * Should optimize alignment
   * Needs libtorrent1
   * @default true
   */
  optimizeAlignment?: boolean
  /**
   * Torrent piece size
   * @default 0
   */
  pieceSize?: number
  /**
   * Whether created torrent should be private
   * @default false
   */
  private?: boolean
  /**
   * Task progress
   * only if status === RUNNING
   * Between 0 and 100, as integer
   */
  progress?: number
  /**
   * Source path containing files to include in torrent
   */
  sourcePath: string
  /**
   * Task status
   */
  status: TorrentCreatorTaskStatus
  taskID: string
  /**
   * Source metadata field
   * used for cross-seeding by some private trackers
   * @since 5.1.0
   */
  source?: string
  /**
   * Unix timestamp since WebAPI >= v2.16.0 (qBittorrent 5.3), date string before
   * @example Wed May 20 03:40:13 1998
   */
  timeAdded: number | string
  /**
   * Missing until the task is finished, same format as `timeAdded`
   */
  timeFinished?: number | string
  /**
   * Missing until the task is started, same format as `timeAdded`
   */
  timeStarted?: number | string
  /**
   * Output torrent path
   */
  torrentFilePath?: string
  /**
   * Trackers list
   */
  trackers?: string[]
  /**
   * URL seeds list
   */
  urlSeeds?: string[]
}
