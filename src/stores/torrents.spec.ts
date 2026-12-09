import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { useTorrentStore } from './torrents'
import { useTrackerStore } from './trackers'
import { TorrentState } from '@/constants/qbit'
import { TrackerSpecialFilter } from '@/constants/vuetorrent'
import { RawQbitTorrent } from '@/types/qbit/models'

beforeEach(() => {
  setActivePinia(createTestingPinia({ stubActions: false }))
})

function makeTorrent(overrides: Partial<RawQbitTorrent> = {}): RawQbitTorrent {
  return {
    name: 'torrent',
    state: TorrentState.UPLOADING,
    tags: '',
    ratio: 0,
    tracker: 'https://tracker.example.com/announce',
    trackers_count: 1,
    ...overrides,
  } as RawQbitTorrent
}

function setupStores() {
  const trackerStore = useTrackerStore()
  const torrentStore = useTorrentStore()
  trackerStore.syncFromMaindata(true, [['https://tracker.example.com/announce', ['ok', 'error', 'announce', 'warning']]])
  torrentStore.syncFromMaindata(true, [
    ['ok', makeTorrent()],
    ['error', makeTorrent({ has_tracker_error: true })],
    ['announce', makeTorrent({ has_other_announce_error: true })],
    ['warning', makeTorrent({ has_tracker_warning: true })],
  ])
  return torrentStore
}

describe('stores/torrents/tracker status filters', () => {
  test('counts torrents for each tracker status', () => {
    const torrentStore = setupStores()

    expect(torrentStore.torrentsByTracker[TrackerSpecialFilter.TRACKER_ERROR]).toBe(1)
    expect(torrentStore.torrentsByTracker[TrackerSpecialFilter.ANNOUNCE_ERROR]).toBe(1)
    expect(torrentStore.torrentsByTracker[TrackerSpecialFilter.TRACKER_WARNING]).toBe(1)
  })

  test.each([
    [TrackerSpecialFilter.TRACKER_ERROR, 'error'],
    [TrackerSpecialFilter.ANNOUNCE_ERROR, 'announce'],
    [TrackerSpecialFilter.TRACKER_WARNING, 'warning'],
  ])('filters torrents by tracker status %s', async (filter, expectedHash) => {
    const torrentStore = setupStores()
    torrentStore.trackerFilterInclude = [filter]
    await nextTick()

    expect(torrentStore.processedTorrents.map(t => t.hash)).toEqual([expectedHash])
  })

  test('ignores tracker statuses when qBittorrent does not report them', () => {
    const torrentStore = setupStores()
    torrentStore.syncFromMaindata(true, [['ok', makeTorrent()]])

    expect(torrentStore.torrentsByTracker[TrackerSpecialFilter.TRACKER_ERROR]).toBeUndefined()
  })
})

describe('stores/trackers/full sync', () => {
  test('refreshes tracker-dependent counts after a full sync', () => {
    const torrentStore = setupStores()
    const trackerStore = useTrackerStore()
    expect(torrentStore.torrentsByTracker[TrackerSpecialFilter.UNTRACKED]).toBeUndefined()

    trackerStore.syncFromMaindata(true, [['https://tracker.example.com/announce', ['ok']]])

    expect(torrentStore.torrentsByTracker[TrackerSpecialFilter.UNTRACKED]).toBe(3)
  })
})
