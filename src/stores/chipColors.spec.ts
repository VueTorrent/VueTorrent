import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useAppStore } from './app'
import { useCategoryStore } from './categories'
import { useChipColorStore } from './chipColors'
import { useTagStore } from './tags'

const mocks = vi.hoisted(() => ({
  createTag: vi.fn(),
  deleteTags: vi.fn(),
  getTorrents: vi.fn(),
  addTorrentTag: vi.fn(),
  createCategory: vi.fn(),
  editCategory: vi.fn(),
  deleteCategory: vi.fn(),
  setCategory: vi.fn(),
}))

vi.mock('@/services/qbit', () => ({ default: mocks }))
vi.mock('./torrents', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useTorrentStore: defineStore('torrents', () => ({ torrents: ref([]) })) }
})

vi.mock('./vuetorrent', async () => {
  const { defineStore } = await import('pinia')
  return {
    useVueTorrentStore: defineStore('vuetorrent', () => ({
      renameTagFavourite: vi.fn(),
      removeTagFavourites: vi.fn(),
      renameCategoryFavourite: vi.fn(),
      removeCategoryFavourites: vi.fn(),
    })),
  }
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

  test('keeps tag and category colors apart, without trimming category names', () => {
    const store = availableStore()

    store.setColor('category', [' a'], '#FF0000')

    expect(store.getColor('category', ' a')).toBe('#FF0000')
    expect(store.getColor('tag', ' a')).toBeUndefined()
    expect(store.tags).toEqual({})
  })

  test('renaming a category moves its color', async () => {
    const store = availableStore()
    store.setColor('category', ['old'], '#FF0000')

    await useCategoryStore().editCategory({ name: 'new', savePath: '' }, 'old')

    expect(store.categories).toEqual({ new: '#FF0000' })
  })

  test.each([
    [true, { 'a-b': '#FF0000' }],
    [false, { 'a/b': '#FF0000', 'a-b': '#FF0000' }],
  ])('deleting a category with subcategories %s removes the matching colors', async (subcategories, remaining) => {
    const store = availableStore()
    useAppStore().webApiVersion = '2.11.4'
    const categoryStore = useCategoryStore()
    categoryStore.serverUseSubcategories = subcategories
    categoryStore.syncFromMaindata(
      true,
      ['a', 'a/b', 'a-b'].map(name => [name, { name }])
    )
    store.setColor('category', ['a', 'a/b', 'a-b'], '#FF0000')

    await categoryStore.deleteCategories(['a'])

    expect(store.categories).toEqual(remaining)
  })

  test.each(['old ', ' old', '   '])('renaming a tag to %j leaves it alone', async name => {
    const store = availableStore()
    store.setColor('tag', ['old'], '#FF0000')

    await useTagStore().editTag('old', name)

    expect(mocks.createTag).not.toHaveBeenCalled()
    expect(mocks.deleteTags).not.toHaveBeenCalled()
    expect(store.tags).toEqual({ old: '#FF0000' })
  })

  test('deleting a tag removes its color', async () => {
    const store = availableStore()
    store.setColor('tag', ['a', 'b'], '#FF0000')

    await useTagStore().deleteTags(['a'])

    expect(store.tags).toEqual({ b: '#FF0000' })
  })
})
