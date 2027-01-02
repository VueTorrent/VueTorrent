import { useTorrentBuilder } from './TorrentBuilder'
import { TorrentState } from '@/constants/qbit'
import { QbitTorrent } from '@/types/qbit/models'
import { ShareLimitAction, ShareLimitsMode } from '@/types/vuetorrent'

function makeQbitTorrent(overrides: Partial<QbitTorrent> = {}): QbitTorrent {
  return {
    added_on: 1,
    amount_left: 0,
    auto_tmm: false,
    availability: 1,
    num_complete: 1,
    num_incomplete: 1,
    category: '',
    comment: '',
    completion_on: 0,
    content_path: 'foo/bar',
    dl_limit: -1,
    dlspeed: 0,
    download_path: '/downloads',
    downloaded: 0,
    downloaded_session: 0,
    eta: 0,
    f_l_piece_prio: false,
    force_start: false,
    has_metadata: true,
    hash: 'abc123',
    inactive_seeding_time_limit: -2,
    infohash_v1: 'hashv1',
    infohash_v2: 'hashv2',
    last_activity: 0,
    magnet_uri: '',
    name: 'test torrent',
    num_leechs: 0,
    num_seeds: 0,
    popularity: 0,
    priority: 0,
    private: false,
    progress: 0,
    ratio: 0,
    ratio_limit: -2,
    share_limit_action: ShareLimitAction.DEFAULT,
    share_limits_mode: ShareLimitsMode.MATCH_ANY,
    reannounce: 0,
    root_path: '/',
    save_path: '/save',
    seeding_time: 0,
    seeding_time_limit: -2,
    seen_complete: 0,
    seq_dl: false,
    size: 0,
    state: TorrentState.DOWNLOADING,
    super_seeding: false,
    tags: '',
    time_active: 0,
    total_size: 0,
    tracker: '',
    trackers_count: 0,
    up_limit: -1,
    uploaded: 0,
    uploaded_session: 0,
    upspeed: 0,
    ...overrides,
  } as QbitTorrent
}

describe('composables/TorrentBuilder/error', () => {
  const { buildFromQbit } = useTorrentBuilder()

  it.each([
    ['No space left on device', 'No space left on device'],
    ['  Permission denied  ', 'Permission denied'],
    ['', undefined],
    ['   ', undefined],
    [undefined, undefined],
  ])('maps error %j to %j', (raw, expected) => {
    const torrent = buildFromQbit(makeQbitTorrent({ error: raw }))

    expect(torrent.error).toBe(expected)
  })
})

describe('composables/TorrentBuilder/completed_on', () => {
  const { buildFromQbit } = useTorrentBuilder()

  it.each([
    ['a completed torrent', 1700000000, 1700000000],
    ['an incomplete torrent', -1, -1],
    ['an incomplete torrent in UTC', 0, -1],
    ['an incomplete torrent in UTC-8', 28800, -1],
  ])('maps the date of %s', (_, raw, expected) => {
    const torrent = buildFromQbit(makeQbitTorrent({ completion_on: raw }))

    expect(torrent.completed_on).toBe(expected)
  })
})

describe('composables/TorrentBuilder/share_limits_mode', () => {
  const { buildFromQbit } = useTorrentBuilder()

  it.each([
    ['MatchAny', ShareLimitsMode.MATCH_ANY],
    ['MatchAll', ShareLimitsMode.MATCH_ALL],
  ])('maps the %s string to the matching enum value', (raw, expected) => {
    const torrent = buildFromQbit(makeQbitTorrent({ share_limits_mode: raw as unknown as ShareLimitsMode }))

    expect(torrent.share_limits_mode).toBe(expected)
  })

  it('keeps numeric enum values unchanged', () => {
    const torrent = buildFromQbit(makeQbitTorrent({ share_limits_mode: ShareLimitsMode.MATCH_ALL }))

    expect(torrent.share_limits_mode).toBe(ShareLimitsMode.MATCH_ALL)
  })

  it('falls back to Default when the mode is missing', () => {
    const torrent = buildFromQbit(makeQbitTorrent({ share_limits_mode: undefined }))

    expect(torrent.share_limits_mode).toBe(ShareLimitsMode.MATCH_ANY)
  })
})

describe('composables/TorrentBuilder/hasMetadata', () => {
  const { buildFromQbit } = useTorrentBuilder()

  it.each([true, false])('uses has_metadata when qBittorrent sends %s', has_metadata => {
    const torrent = buildFromQbit(makeQbitTorrent({ has_metadata }))

    expect(torrent.hasMetadata).toBe(has_metadata)
  })

  it.each([
    [TorrentState.META_DL, false],
    [TorrentState.FORCED_META_DL, false],
    [TorrentState.DOWNLOADING, true],
    [TorrentState.UPLOADING, true],
  ])('falls back to the %s state when has_metadata is missing (qBittorrent < 5.0)', (state, expected) => {
    const torrent = buildFromQbit(makeQbitTorrent({ has_metadata: undefined, state }))

    expect(torrent.hasMetadata).toBe(expected)
  })
})

describe('composables/TorrentBuilder/avg speeds', () => {
  const { buildFromQbit } = useTorrentBuilder()

  it('averages over the download and active durations', () => {
    const torrent = buildFromQbit(makeQbitTorrent({ downloaded: 1500, uploaded: 600, time_active: 60, seeding_time: 10 }))

    expect(torrent.avgDownloadSpeed).toBe(30)
    expect(torrent.avgUploadSpeed).toBe(10)
  })

  it('reports 0 instead of a negative speed when no time was spent downloading', () => {
    // Added already complete: all the active time is seeding time
    const seedingOnly = buildFromQbit(makeQbitTorrent({ downloaded: 1500, uploaded: 600, time_active: 30, seeding_time: 30 }))
    expect(seedingOnly.avgDownloadSpeed).toBe(0)
    expect(seedingOnly.avgUploadSpeed).toBe(20)

    const justAdded = buildFromQbit(makeQbitTorrent({ downloaded: 1500, uploaded: 600, time_active: 0, seeding_time: 0 }))
    expect(justAdded.avgDownloadSpeed).toBe(0)
    expect(justAdded.avgUploadSpeed).toBe(0)
  })

  it('reports 0 when the seeding time exceeds the active time', () => {
    const torrent = buildFromQbit(makeQbitTorrent({ downloaded: 1500, time_active: 30, seeding_time: 45 }))

    expect(torrent.avgDownloadSpeed).toBe(0)
  })
})
