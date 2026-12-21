import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { useCategoryStore } from './categories'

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
