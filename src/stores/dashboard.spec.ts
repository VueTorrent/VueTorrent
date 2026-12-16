import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { useDashboardStore } from './dashboard'
import { useTorrentStore } from './torrents'
import { TorrentState } from '@/constants/qbit'
import { RawQbitTorrent } from '@/types/qbit/models'

// The dashboard store reads two settings from the settings store, which needs a router, a theme and i18n to exist. Replace it by a minimal stand-in.
vi.mock('./vuetorrent', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useVueTorrentStore: defineStore('vuetorrent', () => ({ paginationSize: ref(15), useBinarySize: ref(false) })) }
})
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

beforeEach(() => {
  setActivePinia(createTestingPinia({ stubActions: false }))
})

function makeTorrent(): RawQbitTorrent {
  return { name: 'torrent', state: TorrentState.UPLOADING, tags: '', ratio: 0, tracker: '', size: 1 } as RawQbitTorrent
}

function setup(hashes: string[]) {
  const torrentStore = useTorrentStore()
  torrentStore.syncFromMaindata(
    true,
    hashes.map<[string, RawQbitTorrent]>(hash => [hash, makeTorrent()])
  )
  return useDashboardStore()
}

describe('stores/dashboard/selection anchor', () => {
  test('deselecting the last torrent clears the anchor, so a shift-click does not start from it', async () => {
    const dashboard = setup(['a', 'b', 'c', 'd'])
    dashboard.selectTorrent('a')
    dashboard.toggleSelect('a')
    await nextTick()

    expect(dashboard.selectedTorrents).toEqual([])
    expect(dashboard.latestSelectedTorrent).toBeUndefined()

    // Without an anchor there is no range to select
    dashboard.spanTorrentSelection('d')
    expect(dashboard.selectedTorrents).toEqual([])
  })

  test('keeps the anchor while other torrents are still selected', () => {
    const dashboard = setup(['a', 'b', 'c'])
    dashboard.selectTorrent('a')
    dashboard.selectTorrent('b')
    dashboard.toggleSelect('a')

    expect(dashboard.selectedTorrents).toEqual(['b'])
    expect(dashboard.latestSelectedTorrent).toBe('b')
  })

  test('deselecting a torrent that is not selected leaves the anchor alone', () => {
    const dashboard = setup(['a', 'b'])
    dashboard.selectTorrent('a')
    dashboard.toggleSelect('b')
    dashboard.toggleSelect('b')

    expect(dashboard.latestSelectedTorrent).toBe('b')
  })
})

describe('stores/dashboard/selection', () => {
  test('selects a range between the anchor and a shift-clicked torrent', async () => {
    const dashboard = setup(['a', 'b', 'c', 'd'])
    // the filtered and sorted list is derived by watchers
    await nextTick()
    const order = useTorrentStore().processedTorrents.map(t => t.hash)
    expect(order).toHaveLength(4)

    dashboard.selectTorrent(order[0])
    dashboard.spanTorrentSelection(order[2])

    expect(dashboard.selectedTorrents).toEqual(order.slice(0, 3))
  })

  test('selecting several torrents adds each once and anchors on the last', () => {
    const dashboard = setup(['a', 'b', 'c'])
    dashboard.selectTorrent('a')
    dashboard.selectTorrents('a', 'b', 'c', 'b')

    expect(dashboard.selectedTorrents).toEqual(['a', 'b', 'c'])
    expect(dashboard.latestSelectedTorrent).toBe('b')
    expect(dashboard.isSelectionMultiple).toBe(true)
  })

  test('reports membership through the set lookup', () => {
    const dashboard = setup(['a', 'b'])
    dashboard.selectTorrent('a')

    expect(dashboard.isTorrentInSelection('a')).toBe(true)
    expect(dashboard.isTorrentInSelection('b')).toBe(false)
    dashboard.toggleSelect('a')
    expect(dashboard.isTorrentInSelection('a')).toBe(false)
  })
})
