import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useAppStore } from './app'
import { useCategoryStore } from './categories'
import { useMaindataStore } from './maindata'

const mocks = vi.hoisted(() => ({ getMaindata: vi.fn() }))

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
  return { useVueTorrentStore: defineStore('vuetorrent', () => ({ refreshInterval: ref(2000), redirectToLogin: vi.fn() })) }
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

describe('stores/categories/subcategoriesMode', () => {
  test.each([
    ['2.8.19', undefined, 'unsupported', false],
    ['2.8.19', true, 'unsupported', false],
    ['2.9.2', undefined, 'optional', false],
    ['2.9.2', false, 'optional', false],
    ['2.9.2', true, 'optional', true],
    ['2.14.0', true, 'optional', true],
    ['2.15.0', undefined, 'always', true],
    ['2.16.2', false, 'always', true],
  ] as const)('WebAPI %s, use_subcategories %s -> %s, enabled %s', (webApi, flag, mode, enabled) => {
    const appStore = useAppStore()
    const store = useCategoryStore()
    appStore.webApiVersion = webApi
    store.serverUseSubcategories = flag

    expect(store.subcategoriesMode).toBe(mode)
    expect(store.subcategoriesEnabled).toBe(enabled)
  })

  test('reacts to WebAPI version changes', () => {
    const appStore = useAppStore()
    const store = useCategoryStore()
    store.serverUseSubcategories = true

    appStore.webApiVersion = '2.8.0'
    expect(store.subcategoriesEnabled).toBe(false)
    appStore.webApiVersion = '2.9.0'
    expect(store.subcategoriesEnabled).toBe(true)
  })

  test('$reset clears the server flag', () => {
    const store = useCategoryStore()
    store.serverUseSubcategories = true
    store.$reset()
    expect(store.serverUseSubcategories).toBeUndefined()
  })
})

describe('stores/maindata -> categories use_subcategories feed', () => {
  test('server_state flag reaches the category store and survives partial updates', async () => {
    const maindata = useMaindataStore()
    const store = useCategoryStore()

    mocks.getMaindata.mockResolvedValueOnce({ rid: 1, full_update: true, server_state: { use_subcategories: true } })
    await maindata.syncMaindata()
    expect(store.serverUseSubcategories).toBe(true)

    mocks.getMaindata.mockResolvedValueOnce({ rid: 2, server_state: { dl_info_speed: 1 } })
    await maindata.syncMaindata()
    expect(store.serverUseSubcategories).toBe(true)

    mocks.getMaindata.mockResolvedValueOnce({ rid: 3, server_state: { use_subcategories: false } })
    await maindata.syncMaindata()
    expect(store.serverUseSubcategories).toBe(false)
  })

  test('flag stays undefined when the server does not send it', async () => {
    const maindata = useMaindataStore()
    const store = useCategoryStore()

    mocks.getMaindata.mockResolvedValueOnce({ rid: 1, full_update: true, server_state: { dl_info_speed: 1 } })
    await maindata.syncMaindata()
    expect(store.serverUseSubcategories).toBeUndefined()
  })
})
