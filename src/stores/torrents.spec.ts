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

describe('stores/torrents/identity stability', () => {
  test('keeps the same torrent object for torrents that did not change between syncs', () => {
    const torrentStore = setupStores()
    const before = new Map(torrentStore.torrents.map(t => [t.hash, t]))

    torrentStore.syncFromMaindata(false, [['error', { dlspeed: 1234 }]])
    const after = new Map(torrentStore.torrents.map(t => [t.hash, t]))

    expect(after.get('ok')).toBe(before.get('ok'))
    expect(after.get('announce')).toBe(before.get('announce'))
    expect(after.get('warning')).toBe(before.get('warning'))
    expect(after.get('error')).not.toBe(before.get('error'))
    expect(after.get('error')?.dlspeed).toBe(1234)
  })

  test('does not recompute the torrent list when a sync carries no torrent changes', () => {
    const torrentStore = setupStores()
    const before = torrentStore.torrents

    torrentStore.syncFromMaindata(false, [])
    torrentStore.syncFromMaindata(false, [], [])

    expect(torrentStore.torrents).toBe(before)
  })

  test('drops removed torrents', () => {
    const torrentStore = setupStores()

    torrentStore.syncFromMaindata(false, [], ['ok'])

    expect(torrentStore.torrents.map(t => t.hash)).toEqual(['error', 'announce', 'warning'])
  })

  test('adds torrents that appear in a partial sync', () => {
    const torrentStore = setupStores()

    torrentStore.syncFromMaindata(false, [['new', makeTorrent({ name: 'brand new' })]])

    expect(torrentStore.torrents.find(t => t.hash === 'new')?.name).toBe('brand new')
  })
})
