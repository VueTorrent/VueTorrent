import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useAppStore } from './app'
import { useCategoryStore } from './categories'
import { useTorrentStore } from './torrents'
import { TorrentState } from '@/constants/qbit'

const mocks = vi.hoisted(() => ({ getMaindata: vi.fn(), deleteCategory: vi.fn() }))

vi.mock('@/services/qbit', () => ({ default: mocks }))
vi.mock('./dashboard', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useDashboardStore: defineStore('dashboard', () => ({ selectedTorrents: ref<string[]>([]) })) }
})
vi.mock('./navbar', async () => {
  const { defineStore } = await import('pinia')
  return { useNavbarStore: defineStore('navbar', () => ({ pushTimeData: vi.fn(), pushDownloadData: vi.fn(), pushUploadData: vi.fn() })) }
})
vi.mock('./vuetorrent', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useVueTorrentStore: defineStore('vuetorrent', () => ({ refreshInterval: ref(2000), redirectToLogin: vi.fn(), removeCategoryFavourites: vi.fn() })) }
})

beforeEach(() => {
  vi.clearAllMocks()
  setActivePinia(createTestingPinia({ stubActions: false }))
})

describe('stores/categories/syncFromMaindata', () => {
  beforeEach(() => {
    setActivePinia(createTestingPinia({ stubActions: false }))
  })

  test('maps share limits from qBittorrent payload', () => {
    const store = useCategoryStore()
    store.syncFromMaindata(true, [
      [
        'Movies',
        {
          name: 'Movies',
          savePath: '/data/movies',
          download_path: false,
          ratio_limit: 2.5,
          seeding_time_limit: 1440,
          inactive_seeding_time_limit: -1,
          share_limits_mode: 'MatchAll',
          share_limit_action: 'RemoveWithContent',
        },
      ],
    ])

    expect(store.getCategoryFromName('Movies')).toMatchObject({
      ratioLimit: 2.5,
      seedingTimeLimit: 1440,
      inactiveSeedingTimeLimit: -1,
      shareLimitsMode: 'MatchAll',
      shareLimitAction: 'RemoveWithContent',
    })
  })

  test('keeps share limits on partial updates', () => {
    const store = useCategoryStore()
    store.syncFromMaindata(true, [['TV', { name: 'TV', savePath: '/tv', ratio_limit: 1, share_limit_action: 'Stop' }]])
    store.syncFromMaindata(false, [['TV', { savePath: '/tv2' }]])

    expect(store.getCategoryFromName('TV')).toMatchObject({ savePath: '/tv2', ratioLimit: 1, shareLimitAction: 'Stop' })
  })

  test('leaves share limits undefined on older qBittorrent', () => {
    const store = useCategoryStore()
    store.syncFromMaindata(true, [['Old', { name: 'Old', savePath: '/old' }]])

    const cat = store.getCategoryFromName('Old')
    expect(cat?.ratioLimit).toBeUndefined()
    expect(cat?.shareLimitAction).toBeUndefined()
  })
})

function seed(names: string[], torrentCategories: string[]) {
  const store = useCategoryStore()
  const torrentStore = useTorrentStore()
  store.syncFromMaindata(
    true,
    names.map(name => [name, { name, savePath: '' }])
  )
  torrentStore.syncFromMaindata(
    true,
    torrentCategories.map((category, i) => [`hash${i}`, { name: `t${i}`, category, state: TorrentState.UPLOADING, tags: '' }])
  )
  return store
}

describe('stores/categories tree', () => {
  const names = ['Music', 'Movies', 'Movies/Action', 'Movies/Action/Test', 'Movies/Drama']
  const torrentCategories = ['Movies/Action', 'Movies/Action', 'Movies/Action/Test', 'Music', '']

  test('enabled: tree order, short names and aggregate counts', () => {
    useAppStore().webApiVersion = '2.15.0'
    const store = seed(names, torrentCategories)

    expect(store.categoryTree.map(n => n.name)).toEqual(['Movies', 'Music'])
    expect(store.categoryNodes.map(n => [n.name, n.shortName, n.ownCount, n.totalCount])).toEqual([
      ['Movies', 'Movies', 0, 3],
      ['Movies/Action', 'Action', 2, 3],
      ['Movies/Action/Test', 'Test', 1, 1],
      ['Movies/Drama', 'Drama', 0, 0],
      ['Music', 'Music', 1, 1],
    ])
  })

  test('disabled: flat list with exact counts, same as the sorted category list', () => {
    useAppStore().webApiVersion = '2.9.2'
    const store = seed(names, torrentCategories)
    store.serverUseSubcategories = false

    expect(store.categoryNodes.map(n => n.name)).toEqual(store.categories.map(c => c.name))
    expect(store.categoryNodes.every(n => n.parent === undefined && n.shortName === n.name && n.totalCount === n.ownCount)).toBe(true)
    expect(store.categoryNodes.find(n => n.name === 'Movies')!.totalCount).toBe(0)
    expect(store.categoryNodes.find(n => n.name === 'Movies/Action')!.totalCount).toBe(2)
  })

  test('reacts to the server flag and the WebAPI version', () => {
    const appStore = useAppStore()
    appStore.webApiVersion = '2.9.2'
    const store = seed(names, torrentCategories)

    store.serverUseSubcategories = false
    expect(store.categoryTree).toHaveLength(5)
    store.serverUseSubcategories = true
    expect(store.categoryTree).toHaveLength(2)
    appStore.webApiVersion = '2.8.0'
    expect(store.categoryTree).toHaveLength(5)
  })

  test('picks up category and torrent updates', () => {
    useAppStore().webApiVersion = '2.15.0'
    const store = seed(['A'], [])
    expect(store.categoryNodes.map(n => n.name)).toEqual(['A'])

    store.syncFromMaindata(false, [['A/B', { name: 'A/B', savePath: '' }]])
    useTorrentStore().syncFromMaindata(false, [['h', { name: 't', category: 'A/B', state: TorrentState.UPLOADING, tags: '' }]])
    expect(store.categoryNodes.map(n => [n.name, n.totalCount])).toEqual([
      ['A', 1],
      ['A/B', 1],
    ])

    store.syncFromMaindata(false, [], ['A/B'])
    expect(store.categoryNodes.map(n => n.name)).toEqual(['A'])
  })
})

describe('stores/categories unusedCategories', () => {
  const names = ['Movies', 'Movies/Action', 'Movies/Drama', 'Music', 'Empty']
  const torrentCategories = ['Movies/Action']

  test('enabled: a parent with used descendants is not unused', () => {
    useAppStore().webApiVersion = '2.15.0'
    const store = seed(names, torrentCategories)
    expect(store.unusedCategories).toEqual(['Empty', 'Movies/Drama', 'Music'])
  })

  test('disabled: exact counts, so the parent is unused', () => {
    useAppStore().webApiVersion = '2.9.2'
    const store = seed(names, torrentCategories)
    store.serverUseSubcategories = false
    expect(store.unusedCategories).toEqual(['Empty', 'Movies', 'Movies/Drama', 'Music'])
  })
})

describe('stores/categories getDescendantNames', () => {
  const names = ['Movies', 'Movies/Action', 'Movies/Action/Test', 'Movies2', 'Music']

  test('enabled: returns all descendants but not similar names or itself', () => {
    useAppStore().webApiVersion = '2.15.0'
    const store = seed(names, [])
    expect(store.getDescendantNames('Movies')).toEqual(['Movies/Action', 'Movies/Action/Test'])
    expect(store.getDescendantNames('Movies/Action')).toEqual(['Movies/Action/Test'])
    expect(store.getDescendantNames('Music')).toEqual([])
    expect(store.getDescendantNames('Unknown')).toEqual([])
  })

  test('disabled: always empty', () => {
    useAppStore().webApiVersion = '2.9.2'
    const store = seed(names, [])
    store.serverUseSubcategories = false
    expect(store.getDescendantNames('Movies')).toEqual([])
  })
})

describe('stores/categories deleteUnusedCategories', () => {
  async function deleted(names: string[], torrentCategories: string[], webApiVersion = '2.15.0', flag?: boolean) {
    useAppStore().webApiVersion = webApiVersion
    const store = seed(names, torrentCategories)
    store.serverUseSubcategories = flag
    await store.deleteUnusedCategories()
    return mocks.deleteCategory.mock.calls.map(call => call[0])
  }

  test('a fully unused tree is removed through its top category only', async () => {
    const calls = await deleted(['Movies', 'Movies/Action', 'Movies/Action/Test', 'Movies/Drama', 'Music'], [])
    expect(calls).toEqual([['Movies', 'Music']])
  })

  test('unused subcategories of a category that has torrents are removed on their own', async () => {
    const calls = await deleted(['Movies', 'Movies/Action', 'Movies/Drama', 'Music'], ['Movies', 'Music'])
    expect(calls).toEqual([['Movies/Action', 'Movies/Drama']])
  })

  test('a category is kept as long as something below it has torrents', async () => {
    const calls = await deleted(['A', 'A/B', 'A/B/C', 'A/X', 'A/X/Y'], ['A/B/C'])
    expect(calls).toEqual([['A/X']])
  })

  test('nothing is sent when every category is in use', async () => {
    const calls = await deleted(['A', 'A/B'], ['A/B'])
    expect(calls).toEqual([])
  })

  test('nothing is sent without categories', async () => {
    expect(await deleted([], [])).toEqual([])
  })

  test('similar names are not covered by each other', async () => {
    const calls = await deleted(['Movies', 'Movies2', 'Movies 2', 'Movies-old'], [])
    expect(calls).toEqual([['Movies', 'Movies 2', 'Movies-old', 'Movies2']])
  })

  test('a subcategory without its parent is removed on its own', async () => {
    const calls = await deleted(['A/B/C', 'A/B/C/D', 'Z'], [])
    expect(calls).toEqual([['A/B/C', 'Z']])
  })

  test('optional mode with the server flag on removes the top categories only', async () => {
    const calls = await deleted(['Movies', 'Movies/Action'], [], '2.11.4', true)
    expect(calls).toEqual([['Movies']])
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
  ] as const)('%s: every unused category is sent, as the server does not remove subcategories', async (_, webApi, flag) => {
    const calls = await deleted(['Movies', 'Movies/Action', 'Movies/Drama', 'Music'], ['Movies/Action'], webApi, flag)
    expect(calls).toEqual([['Movies', 'Movies/Drama', 'Music']])
  })

  test('the confirmation list still shows every category that goes away', () => {
    useAppStore().webApiVersion = '2.15.0'
    const store = seed(['Movies', 'Movies/Action', 'Music'], [])
    expect(store.unusedCategories).toEqual(['Movies', 'Movies/Action', 'Music'])
  })
})

describe('stores/categories category names that every object has', () => {
  const names = ['constructor', '__proto__', 'toString', 'plain']

  test('are counted like any other name', () => {
    useAppStore().webApiVersion = '2.15.0'
    const store = seed(names, ['constructor', 'constructor', '__proto__', 'toString', 'plain', 'plain', 'plain', ''])

    expect(store.torrentsByCategory).toBeInstanceOf(Map)
    expect([...store.torrentsByCategory].sort(([a], [b]) => a.localeCompare(b))).toEqual([
      ['', 1],
      ['__proto__', 1],
      ['constructor', 2],
      ['plain', 3],
      ['toString', 1],
    ])
    expect(Object.fromEntries(store.categoryNodes.map(n => [n.name, [n.ownCount, n.totalCount]]))).toMatchObject({ constructor: [2, 2], toString: [1, 1], plain: [3, 3] })
    expect(store.categoryNodes.find(n => n.name === '__proto__')).toMatchObject({ ownCount: 1, totalCount: 1 })
  })

  test('without torrents they are unused and can be removed', async () => {
    useAppStore().webApiVersion = '2.15.0'
    const store = seed(names, ['plain'])

    expect(store.categoryNodes.every(n => typeof n.ownCount === 'number' && typeof n.totalCount === 'number')).toBe(true)
    expect([...store.unusedCategories].sort()).toEqual(['__proto__', 'constructor', 'toString'])

    await store.deleteUnusedCategories()
    expect(mocks.deleteCategory).toHaveBeenCalledTimes(1)
    expect([...mocks.deleteCategory.mock.calls[0][0]].sort()).toEqual(['__proto__', 'constructor', 'toString'])
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
  ] as const)('%s: they are counted and removable too', (_, webApi, flag) => {
    useAppStore().webApiVersion = webApi
    const store = seed(names, ['constructor', 'plain'])
    store.serverUseSubcategories = flag

    expect(store.categoryNodes.find(n => n.name === 'constructor')).toMatchObject({ ownCount: 1, totalCount: 1 })
    expect([...store.unusedCategories].sort()).toEqual(['__proto__', 'toString'])
  })

  test('as subcategories they are counted under their parent', () => {
    useAppStore().webApiVersion = '2.15.0'
    const store = seed(['constructor', 'constructor/__proto__'], ['constructor/__proto__', 'constructor/__proto__'])

    expect(store.categoryNodes.map(n => [n.name, n.ownCount, n.totalCount])).toEqual([
      ['constructor', 0, 2],
      ['constructor/__proto__', 2, 2],
    ])
    expect(store.unusedCategories).toEqual([])
  })
})
