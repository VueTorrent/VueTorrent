import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useChipColorStore } from './chipColors'
import { useTagStore } from './tags'

const mocks = vi.hoisted(() => ({ createTag: vi.fn(), deleteTags: vi.fn(), getTorrents: vi.fn(), addTorrentTag: vi.fn() }))

vi.mock('@/services/qbit', () => ({ default: mocks }))
vi.mock('./torrents', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useTorrentStore: defineStore('torrents', () => ({ torrents: ref([]) })) }
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getTorrents.mockResolvedValue([])
  setActivePinia(createTestingPinia({ stubActions: false }))
})

function availableStore() {
  const store = useChipColorStore()
  store.isAvailable = true
  return store
}

describe('stores/chipColors', () => {
  test('hides the colors until they are available', () => {
    const store = useChipColorStore()
    store.setColor('tag', ['a'], '#FF0000')

    expect(store.getColor('tag', 'a')).toBeUndefined()
    store.isAvailable = true
    expect(store.getColor('tag', 'a')).toBe('#FF0000')
  })

  test('sets and clears the color of several tags, with trimmed names', () => {
    const store = availableStore()

    store.setColor('tag', [' a', 'b ', ''], '#FF0000')
    expect(store.tags).toEqual({ a: '#FF0000', b: '#FF0000' })

    store.setColor('tag', ['a'], null)
    expect(store.tags).toEqual({ b: '#FF0000' })
  })

  test('does not take object members for colors', () => {
    expect(availableStore().getColor('tag', 'constructor')).toBeUndefined()
  })

  test('renaming a tag moves its color', async () => {
    const store = availableStore()
    store.setColor('tag', ['old'], '#FF0000')

    await useTagStore().editTag('old', 'new')

    expect(store.tags).toEqual({ new: '#FF0000' })
  })

  test('renaming a tag without a color keeps the color of the target', async () => {
    const store = availableStore()
    store.setColor('tag', ['new'], '#FF0000')

    await useTagStore().editTag('old', 'new')

    expect(store.tags).toEqual({ new: '#FF0000' })
  })

  test('deleting a tag removes its color', async () => {
    const store = availableStore()
    store.setColor('tag', ['a', 'b'], '#FF0000')

    await useTagStore().deleteTags(['a'])

    expect(store.tags).toEqual({ b: '#FF0000' })
  })
})
