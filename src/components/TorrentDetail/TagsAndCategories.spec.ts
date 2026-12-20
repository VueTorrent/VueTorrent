import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { afterEach, describe, expect, test, vi } from 'vitest'
import TagsAndCategories from './TagsAndCategories.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAppStore, useCategoryStore, useTorrentStore } from '@/stores'
import { Torrent } from '@/types/vuetorrent'

vi.mock('@/services/qbit', () => ({ default: {} }))
vi.mock('@/stores/maindata', async () => {
  const { defineStore } = await import('pinia')
  return { useMaindataStore: defineStore('maindata', () => ({ syncMaindata: vi.fn() })) }
})

const NAMES = ['Movies/Action', 'Movies-old', 'Movies', 'Movies 2', 'Movies/Action/Marvel', 'Movies2', 'Movies/Drama']

let wrapper: VueWrapper | undefined

function mountList(webApiVersion: string, flag?: boolean, category = '') {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  useAppStore().webApiVersion = webApiVersion
  const categoryStore = useCategoryStore()
  categoryStore.serverUseSubcategories = flag
  categoryStore.syncFromMaindata(
    true,
    NAMES.map(name => [name, { name, savePath: '' }])
  )
  const setTorrentCategory = vi.spyOn(useTorrentStore(), 'setTorrentCategory').mockResolvedValue(undefined)

  wrapper = mount(TagsAndCategories, {
    props: { torrent: { hash: 'hash', category, tags: [] } as unknown as Torrent, isActive: true },
    global: { plugins: [pinia, i18n, vuetify] },
  })
  return { setTorrentCategory }
}

function categoryTitles() {
  return wrapper!.findAll('.v-list-item-title').map(title => title.text())
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

describe('TorrentDetail/TagsAndCategories.vue categories', () => {
  test('subcategories follow their parent directly', () => {
    mountList('2.15.0')
    expect(categoryTitles()).toEqual(['Movies', 'Movies/Action', 'Movies/Action/Marvel', 'Movies/Drama', 'Movies 2', 'Movies-old', 'Movies2'])
  })

  test('optional mode with the server flag on groups them too', () => {
    mountList('2.11.4', true)
    expect(categoryTitles().slice(0, 4)).toEqual(['Movies', 'Movies/Action', 'Movies/Action/Marvel', 'Movies/Drama'])
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
  ] as const)('%s: a plain sort on the full name', (_, webApi, flag) => {
    mountList(webApi, flag)
    expect(categoryTitles()).toEqual([...NAMES].sort((a, b) => a.localeCompare(b)))
  })

  test('marks the category of the torrent as active', () => {
    mountList('2.15.0', undefined, 'Movies/Action')

    const active = wrapper!.findAll('.v-list-item--active').map(item => item.text())
    expect(active).toEqual(['Movies/Action'])
  })

  test('clicking a category assigns it, and clicking the current one clears it', async () => {
    const { setTorrentCategory } = mountList('2.15.0', undefined, 'Movies')
    const items = wrapper!.findAll('.v-list-item')

    await items[1].trigger('click')
    expect(setTorrentCategory).toHaveBeenLastCalledWith(['hash'], 'Movies/Action')

    await items[0].trigger('click')
    await flushPromises()
    expect(setTorrentCategory).toHaveBeenLastCalledWith(['hash'], '')
  })
})
