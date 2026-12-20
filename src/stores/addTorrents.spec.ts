import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { useAddTorrentStore } from './addTorrents'
import { useAppStore } from './app'

beforeEach(() => {
  setActivePinia(createTestingPinia({ stubActions: false }))
})

describe('stores/addTorrents/buildPayload', () => {
  test.each([
    ['2.15.1', true, { skip_checking: true }],
    ['2.9.0', false, { skip_checking: false }],
    ['2.16.0', true, { seedMode: true }],
    ['2.16.2', false, { seedMode: false }],
  ])('WebAPI %s with seed_mode=%s sends %o', (webApiVersion, seedMode, expected) => {
    useAppStore().webApiVersion = webApiVersion
    const store = useAddTorrentStore()
    store.addTorrentParams.seed_mode = seedMode

    const payload = store.buildPayload()

    expect(payload).toMatchObject(expected)
    const sentKeys = ['seedMode', 'skip_checking'].filter(key => key in payload)
    expect(sentKeys).toEqual(Object.keys(expected))
  })

  test('maps the other form fields', () => {
    useAppStore().webApiVersion = '2.16.2'
    const store = useAddTorrentStore()
    store.addTorrentParams.save_path = '/downloads'
    store.addTorrentParams.tags = ['a', 'b']
    store.addTorrentParams.stopped = true
    store.form.sequentialDownload = true

    expect(store.buildPayload()).toMatchObject({
      savepath: '/downloads',
      tags: 'a,b',
      stopped: true,
      paused: true,
      sequentialDownload: true,
    })
  })
})

describe('stores/addTorrents/isCategoryValid', () => {
  test.each([undefined, '', 'Movies', 'Movies/Action'])('%j is valid', category => {
    const store = useAddTorrentStore()
    store.addTorrentParams.category = category
    expect(store.isCategoryValid).toBe(true)
  })

  test.each(['/', 'Movies/', '/Movies', 'a//b', 'a\\b'])('%j is invalid', category => {
    const store = useAddTorrentStore()
    store.addTorrentParams.category = category
    expect(store.isCategoryValid).toBe(false)
  })

  test('follows the category as it changes', () => {
    const store = useAddTorrentStore()

    store.addTorrentParams.category = 'Movies/'
    expect(store.isCategoryValid).toBe(false)

    store.addTorrentParams.category = 'Movies/Action'
    expect(store.isCategoryValid).toBe(true)
  })
})
