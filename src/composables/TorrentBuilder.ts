import { TorrentState } from '@/constants/qbit'
import { stateQbitToVt } from '@/constants/vuetorrent'
import { basename, getDomainBody } from '@/helpers'
import { QbitTorrent } from '@/types/qbit/models'
import { ShareLimitAction, ShareLimitActionString, ShareLimitsMode, ShareLimitsModeString, Torrent } from '@/types/vuetorrent'

const DAY_SECONDS = 24 * 60 * 60

export function useTorrentBuilder() {
  function mapShareLimitAction(action: ShareLimitAction | number | ShareLimitActionString | null | undefined): ShareLimitAction {
    if (typeof action === 'number') return action
    if (action == null) return ShareLimitAction.DEFAULT
    if (typeof action === 'string') {
      // map qBittorrent >= 5.2 string values to enum
      switch (action) {
        case 'Default':
          return ShareLimitAction.DEFAULT
        case 'Stop':
          return ShareLimitAction.STOP_TORRENT
        case 'Remove':
          return ShareLimitAction.REMOVE_TORRENT
        case 'RemoveWithContent':
          return ShareLimitAction.REMOVE_TORRENT_AND_FILES
        case 'EnableSuperSeeding':
          return ShareLimitAction.ENABLE_SUPERSEEDING
        default:
          return ShareLimitAction.DEFAULT
      }
    }

    return ShareLimitAction.DEFAULT
  }

  function mapShareLimitsMode(mode: ShareLimitsMode | number | ShareLimitsModeString | null | undefined): ShareLimitsMode {
    if (typeof mode === 'number') return mode
    if (mode == null) return ShareLimitsMode.MATCH_ANY
    if (typeof mode === 'string') {
      // map qBittorrent >= 5.2 string values to enum
      switch (mode) {
        case 'Default':
          return ShareLimitsMode.MATCH_ANY
        case 'MatchAny':
          return ShareLimitsMode.MATCH_ANY
        case 'MatchAll':
          return ShareLimitsMode.MATCH_ALL
        default:
          return ShareLimitsMode.MATCH_ANY
      }
    }

    return ShareLimitsMode.MATCH_ANY
  }

  function buildFromQbit(data: QbitTorrent): Torrent {
    return {
      added_on: data.added_on,
      amount_left: data.amount_left,
      auto_tmm: data.auto_tmm,
      availability: Math.floor(data.availability * 100) / 100,
      available_peers: data.num_incomplete,
      available_seeds: data.num_complete,
      category: data.category,
      comment: data.comment ?? '',
      // Some qBittorrent versions give an incomplete torrent the local midnight of 1970-01-01, hours after 0 west of UTC
      completed_on: data.completion_on > DAY_SECONDS ? data.completion_on : -1,
      content_path: data.content_path,
      dl_limit: data.dl_limit,
      dlspeed: data.dlspeed,
      download_path: data.download_path,
      downloaded: data.downloaded,
      downloaded_session: data.downloaded_session,
      eta: data.eta,
      error: data.error?.trim() || undefined,
      f_l_piece_prio: data.f_l_piece_prio,
      forced: data.force_start,
      hasMetadata: data.has_metadata ?? ![TorrentState.META_DL, TorrentState.FORCED_META_DL].includes(data.state),
      has_other_announce_error: data.has_other_announce_error,
      has_tracker_error: data.has_tracker_error,
      has_tracker_warning: data.has_tracker_warning,
      hash: data.hash,
      inactive_seeding_time_limit: data.inactive_seeding_time_limit,
      infohash_v1: data.infohash_v1,
      infohash_v2: data.infohash_v2,
      last_activity: data.last_activity,
      magnet: data.magnet_uri,
      max_inactive_seeding_time: data.max_inactive_seeding_time,
      max_ratio: data.max_ratio,
      max_seeding_time: data.max_seeding_time,
      name: data.name,
      num_leechs: data.num_leechs,
      num_seeds: data.num_seeds,
      popularity: data.popularity,
      priority: data.priority,
      private: data.private,
      progress: data.progress,
      ratio: Math.round(data.ratio * 100) / 100,
      ratio_limit: data.ratio_limit,
      share_limit_action: mapShareLimitAction(data.share_limit_action),
      share_limits_mode: mapShareLimitsMode(data.share_limits_mode),
      reannounce: data.reannounce,
      rootPath: data.root_path,
      savePath: data.save_path,
      seeding_time: data.seeding_time,
      seeding_time_limit: data.seeding_time_limit,
      seen_complete: data.seen_complete,
      seq_dl: data.seq_dl,
      size: data.size,
      state: stateQbitToVt(data.state),
      super_seeding: data.super_seeding,
      tags: data.tags.length > 0 ? data.tags.split(', ').map(t => t.trim()) : [],
      time_active: data.time_active,
      total_size: data.total_size,
      tracker: data.tracker,
      trackers_count: data.trackers_count,
      up_limit: data.up_limit,
      uploaded: data.uploaded,
      uploaded_session: data.uploaded_session,
      upspeed: data.upspeed,

      get avgDownloadSpeed() {
        // A torrent added already complete spends all its active time seeding, so the
        // download duration is 0 (or negative in inconsistent data): the average is
        // unknown, report 0 instead of a negative speed.
        const dlDuration = this.time_active - this.seeding_time
        return dlDuration > 0 ? this.downloaded / dlDuration : 0
      },
      get avgUploadSpeed() {
        return this.time_active > 0 ? this.uploaded / this.time_active : 0
      },
      get basename_content_path() {
        return basename(this.content_path)
      },
      get basename_download_path() {
        return basename(this.download_path)
      },
      get basename_save_path() {
        return basename(this.savePath)
      },
      get globalSpeed() {
        return this.dlspeed + this.upspeed
      },
      get globalVolume() {
        return this.downloaded + this.uploaded
      },
      get trackerDomain() {
        return getDomainBody(this.tracker)
      },
      get truncated_hash() {
        return this.hash.slice(0, 8)
      },
    }
  }

  return { buildFromQbit }
}
