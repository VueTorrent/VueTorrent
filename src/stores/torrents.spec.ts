import { createTestingPinia } from '@pinia/testing'
import { createPinia, setActivePinia } from 'pinia'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { useAppStore } from './app'
import { useCategoryStore } from './categories'
import { useTorrentStore } from './torrents'
import { useTrackerStore } from './trackers'
import { TorrentState } from '@/constants/qbit'
import { TrackerSpecialFilter } from '@/constants/vuetorrent'
import qbit from '@/services/qbit'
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

describe('stores/torrents/category filter', () => {
  const categories = ['', 'Movies', 'Movies/Action', 'Movies/Action/Marvel', 'Movies/Drama', 'Movies2', 'Music']
  const everything = [...categories].sort()
  const movieTree = ['Movies', 'Movies/Action', 'Movies/Action/Marvel', 'Movies/Drama']

  function setupCategories(webApiVersion: string, useSubcategories?: boolean) {
    useAppStore().webApiVersion = webApiVersion
    useCategoryStore().serverUseSubcategories = useSubcategories
    const torrentStore = useTorrentStore()
    torrentStore.syncFromMaindata(
      true,
      categories.map((category, i) => [`h${i}`, makeTorrent({ name: `t${i}`, category })])
    )
    return torrentStore
  }

  async function shown(torrentStore: ReturnType<typeof useTorrentStore>) {
    await nextTick()
    return torrentStore.processedTorrents.map(t => t.category).sort()
  }

  test('shows everything without a category filter', async () => {
    const torrentStore = setupCategories('2.15.0')
    expect(await shown(torrentStore)).toEqual(everything)
  })

  test.each([
    ['always mode', '2.15.0', undefined],
    ['optional mode with the server flag on', '2.11.4', true],
  ] as const)('%s: includes subcategories of a selected parent', async (_, webApi, flag) => {
    const torrentStore = setupCategories(webApi, flag)
    torrentStore.categoryFilterInclude = ['Movies']
    expect(await shown(torrentStore)).toEqual(movieTree)
  })

  test('a parent minus one subcategory, plus another category', async () => {
    const torrentStore = setupCategories('2.15.0')
    torrentStore.categoryFilterInclude = ['Movies', 'Music']
    torrentStore.categoryFilterExclude = ['Movies/Action']
    expect(await shown(torrentStore)).toEqual(['Movies', 'Movies/Drama', 'Music'])
  })

  test('excluding a subcategory tree keeps everything else, including uncategorized', async () => {
    const torrentStore = setupCategories('2.15.0')
    torrentStore.categoryFilterExclude = ['Movies/Action']
    expect(await shown(torrentStore)).toEqual(['', 'Movies', 'Movies/Drama', 'Movies2', 'Music'])
  })

  test('uncategorized is matched explicitly', async () => {
    const torrentStore = setupCategories('2.15.0')
    torrentStore.categoryFilterInclude = ['']
    expect(await shown(torrentStore)).toEqual([''])
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
  ] as const)('%s: only exact categories match', async (_, webApi, flag) => {
    const torrentStore = setupCategories(webApi, flag)
    torrentStore.categoryFilterInclude = ['Movies']
    expect(await shown(torrentStore)).toEqual(['Movies'])

    torrentStore.categoryFilterInclude = []
    torrentStore.categoryFilterExclude = ['Movies']
    expect(await shown(torrentStore)).toEqual(everything.filter(c => c !== 'Movies'))
  })

  test('follows changes of the server flag', async () => {
    const torrentStore = setupCategories('2.11.4', false)
    torrentStore.categoryFilterInclude = ['Movies']
    expect(await shown(torrentStore)).toEqual(['Movies'])

    useCategoryStore().serverUseSubcategories = true
    expect(await shown(torrentStore)).toEqual(movieTree)
  })

  test('is ignored while the category filter is disabled', async () => {
    const torrentStore = setupCategories('2.15.0')
    torrentStore.categoryFilterInclude = ['Music']
    torrentStore.isCategoryFilterActive = false
    expect(await shown(torrentStore)).toEqual(everything)
  })

  test('is enabled again once both lists are empty', async () => {
    const torrentStore = setupCategories('2.15.0')
    torrentStore.categoryFilterExclude = ['Music']
    await nextTick()
    torrentStore.isCategoryFilterActive = false

    torrentStore.categoryFilterExclude = []
    await nextTick()

    expect(torrentStore.isCategoryFilterActive).toBe(true)
  })

  test('$reset clears both lists', () => {
    const torrentStore = setupCategories('2.15.0')
    torrentStore.categoryFilterInclude = ['Movies']
    torrentStore.categoryFilterExclude = ['Movies/Action']

    torrentStore.$reset()

    expect(torrentStore.categoryFilterInclude).toEqual([])
    expect(torrentStore.categoryFilterExclude).toEqual([])
  })
})

describe('stores/torrents/addTorrents category check', () => {
  function spyOnRequest() {
    return vi.spyOn(qbit, 'addTorrents').mockResolvedValue(undefined)
  }

  test.each(['Movies/', '/Movies', 'a//b', 'a\\b'])('rejects the invalid category %j without sending anything', async category => {
    const request = spyOnRequest()

    await expect(useTorrentStore().addTorrents([], 'magnet:?xt=urn:btih:abc', { category })).rejects.toThrow('not a valid category name')
    expect(request).not.toHaveBeenCalled()
  })

  test.each([undefined, '', 'Movies', 'Movies/Action'])('sends a request with the category %j', async category => {
    const request = spyOnRequest()

    await useTorrentStore().addTorrents([], 'magnet:?xt=urn:btih:abc', { category })

    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0][2]).toEqual({ category })
  })

  test('sends a request without any parameters, as dropping a torrent on the page does', async () => {
    const request = spyOnRequest()

    await useTorrentStore().addTorrents([], 'magnet:?xt=urn:btih:abc')

    expect(request).toHaveBeenCalledTimes(1)
  })
})

describe('stores/torrents/persisted state', () => {
  beforeEach(() => {
    localStorage.clear()
    const pinia = createPinia()
    pinia.use(createPersistedState({ auto: false, key: storeKey => `vuetorrent_${storeKey}` }))
    createApp({}).use(pinia)
    setActivePinia(pinia)
  })

  test('restores the category include and exclude lists', () => {
    localStorage.setItem('vuetorrent_torrents', JSON.stringify({ categoryFilterInclude: ['tv'], categoryFilterExclude: ['tv/old'] }))

    const torrentStore = useTorrentStore()

    expect(torrentStore.categoryFilterInclude).toEqual(['tv'])
    expect(torrentStore.categoryFilterExclude).toEqual(['tv/old'])
  })

  test('turns a category filter saved before include and exclude lists into includes', () => {
    localStorage.setItem('vuetorrent_torrents', JSON.stringify({ categoryFilter: ['tv', ''], textFilter: 'peaky' }))

    const torrentStore = useTorrentStore()

    expect(torrentStore.categoryFilterInclude).toEqual(['tv', ''])
    expect(torrentStore.categoryFilterExclude).toEqual([])
    expect(torrentStore.textFilter).toBe('peaky')
    expect('categoryFilter' in torrentStore.$state).toBe(false)
  })

  test.each(['null', '[]', '"text"', '12', 'not json'])('starts with the defaults when the saved value is %j', saved => {
    localStorage.setItem('vuetorrent_torrents', saved)

    const torrentStore = useTorrentStore()

    expect(torrentStore.categoryFilterInclude).toEqual([])
    expect(torrentStore.categoryFilterExclude).toEqual([])
    expect(torrentStore.textFilter).toBe('')
  })
})
