import { expect, test } from 'vitest'
import { getColorFromName, getRatioColor, getTorrentStateColor, getTorrentStateValue } from './colors'
import { TorrentState } from '@/constants/vuetorrent'

test('helpers/colors/getColorFromName', () => {
  expect(getColorFromName('foo')).toBe('#7b2fde')
  expect(getColorFromName('bar')).toBe('#97e374')
  expect(getColorFromName('baz')).toBe('#447ecf')
})

test('helpers/colors/getRatioColor', () => {
  expect(getRatioColor(0)).toBe('text-ratio-bad')
  expect(getRatioColor(0.4)).toBe('text-ratio-bad')
  expect(getRatioColor(0.5)).toBe('text-ratio-almost')
  expect(getRatioColor(0.9)).toBe('text-ratio-almost')
  expect(getRatioColor(1)).toBe('text-ratio-good')
  expect(getRatioColor(4.9)).toBe('text-ratio-good')
  expect(getRatioColor(5)).toBe('text-ratio-best')
  expect(getRatioColor(10)).toBe('text-ratio-best')
})

test('helpers/colors/getRatioColor with custom thresholds', () => {
  const thresholds = { bad: 0.8, almost: 1.2, good: 6 }
  expect(getRatioColor(0, thresholds)).toBe('text-ratio-bad')
  expect(getRatioColor(0.7, thresholds)).toBe('text-ratio-bad')
  expect(getRatioColor(0.8, thresholds)).toBe('text-ratio-almost')
  expect(getRatioColor(1, thresholds)).toBe('text-ratio-almost')
  expect(getRatioColor(1.2, thresholds)).toBe('text-ratio-good')
  expect(getRatioColor(5.9, thresholds)).toBe('text-ratio-good')
  expect(getRatioColor(6, thresholds)).toBe('text-ratio-best')
  expect(getRatioColor(10, thresholds)).toBe('text-ratio-best')
})

test('helpers/colors/getRatioColor with partial custom thresholds falls back to defaults', () => {
  // Only override `bad`; almost/good should default to 1 and 5
  expect(getRatioColor(0.2, { bad: 0.3 })).toBe('text-ratio-bad')
  expect(getRatioColor(0.3, { bad: 0.3 })).toBe('text-ratio-almost')
  expect(getRatioColor(0.99, { bad: 0.3 })).toBe('text-ratio-almost')
  expect(getRatioColor(1, { bad: 0.3 })).toBe('text-ratio-good')
  expect(getRatioColor(5, { bad: 0.3 })).toBe('text-ratio-best')
})

test('helpers/colors/getTorrentStateColor', () => {
  expect(getTorrentStateColor(TorrentState.UNKNOWN)).toBe('torrent-unknown')
  expect(getTorrentStateColor(TorrentState.ERROR)).toBe('torrent-error')
  expect(getTorrentStateColor(TorrentState.MISSING_FILES)).toBe('torrent-missing_files')
  expect(getTorrentStateColor(TorrentState.META_DOWNLOAD)).toBe('torrent-meta_download')
  expect(getTorrentStateColor(TorrentState.FORCED_META_DOWNLOAD)).toBe('torrent-forced_meta_download')
  expect(getTorrentStateColor(TorrentState.UL_STOPPED)).toBe('torrent-ul_stopped')
  expect(getTorrentStateColor(TorrentState.UL_QUEUED)).toBe('torrent-ul_queued')
  expect(getTorrentStateColor(TorrentState.UL_STALLED)).toBe('torrent-ul_stalled')
  expect(getTorrentStateColor(TorrentState.UPLOADING)).toBe('torrent-uploading')
  expect(getTorrentStateColor(TorrentState.UL_FORCED)).toBe('torrent-ul_forced')
  expect(getTorrentStateColor(TorrentState.DL_STOPPED)).toBe('torrent-dl_stopped')
  expect(getTorrentStateColor(TorrentState.DL_QUEUED)).toBe('torrent-dl_queued')
  expect(getTorrentStateColor(TorrentState.DL_STALLED)).toBe('torrent-dl_stalled')
  expect(getTorrentStateColor(TorrentState.DOWNLOADING)).toBe('torrent-downloading')
  expect(getTorrentStateColor(TorrentState.DL_FORCED)).toBe('torrent-dl_forced')
  expect(getTorrentStateColor(TorrentState.CHECKING_DISK)).toBe('torrent-checking_disk')
  expect(getTorrentStateColor(TorrentState.CHECKING_RESUME_DATA)).toBe('torrent-checking_resume_data')
  expect(getTorrentStateColor(TorrentState.MOVING)).toBe('torrent-moving')
})

test('helpers/colors/getTorrentStateValue', () => {
  expect(getTorrentStateValue(TorrentState.UNKNOWN)).toBe('unknown')
  expect(getTorrentStateValue(TorrentState.ERROR)).toBe('error')
  expect(getTorrentStateValue(TorrentState.MISSING_FILES)).toBe('missing_files')
  expect(getTorrentStateValue(TorrentState.META_DOWNLOAD)).toBe('meta_download')
  expect(getTorrentStateValue(TorrentState.FORCED_META_DOWNLOAD)).toBe('forced_meta_download')
  expect(getTorrentStateValue(TorrentState.UL_STOPPED)).toBe('ul_stopped')
  expect(getTorrentStateValue(TorrentState.UL_QUEUED)).toBe('ul_queued')
  expect(getTorrentStateValue(TorrentState.UL_STALLED)).toBe('ul_stalled')
  expect(getTorrentStateValue(TorrentState.UPLOADING)).toBe('uploading')
  expect(getTorrentStateValue(TorrentState.UL_FORCED)).toBe('ul_forced')
  expect(getTorrentStateValue(TorrentState.DL_STOPPED)).toBe('dl_stopped')
  expect(getTorrentStateValue(TorrentState.DL_QUEUED)).toBe('dl_queued')
  expect(getTorrentStateValue(TorrentState.DL_STALLED)).toBe('dl_stalled')
  expect(getTorrentStateValue(TorrentState.DOWNLOADING)).toBe('downloading')
  expect(getTorrentStateValue(TorrentState.DL_FORCED)).toBe('dl_forced')
  expect(getTorrentStateValue(TorrentState.CHECKING_DISK)).toBe('checking_disk')
  expect(getTorrentStateValue(TorrentState.CHECKING_RESUME_DATA)).toBe('checking_resume_data')
  expect(getTorrentStateValue(TorrentState.MOVING)).toBe('moving')
})
