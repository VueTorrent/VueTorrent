import { createTestingPinia } from '@pinia/testing'
import { mount, VueWrapper } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { afterEach, describe, expect, test, vi } from 'vitest'
import RightClick from './RightClick.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAppStore, useCategoryStore, useDashboardStore, useTorrentStore } from '@/stores'
import { RightClickMenuEntryType } from '@/types/vuetorrent'

vi.mock('@/services/qbit', () => ({ default: {} }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/stores/dashboard', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useDashboardStore: defineStore('dashboard', () => ({ selectedTorrents: ref<string[]>([]) })) }
})
vi.mock('@/stores/maindata', async () => {
  const { defineStore } = await import('pinia')
  return { useMaindataStore: defineStore('maindata', () => ({ syncMaindata: vi.fn() })) }
})

const NAMES = ['Movies/Action', 'Movies-old', 'Movies', 'Movies 2', 'Movies/Action/Marvel', 'Movies2', 'Movies/Drama']

let wrapper: VueWrapper | undefined

function mountMenu(webApiVersion: string, flag?: boolean, names = NAMES) {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  useAppStore().webApiVersion = webApiVersion
  const categoryStore = useCategoryStore()
  categoryStore.serverUseSubcategories = flag
  categoryStore.syncFromMaindata(
    true,
    names.map(name => [name, { name, savePath: '' }])
  )
  const setTorrentCategory = vi.spyOn(useTorrentStore(), 'setTorrentCategory').mockResolvedValue(undefined)
  useDashboardStore().selectedTorrents = ['hash']

  wrapper = mount(RightClick, {
    props: { modelValue: { target: 'hash', isVisible: false, offset: [0, 0] } },
    global: { plugins: [pinia, i18n, vuetify], stubs: { RightClickMenu: true } },
  })
  return { setTorrentCategory }
}

function categoryEntry() {
  const menuData = wrapper!.findComponent({ name: 'RightClickMenu' }).props('menuData') as RightClickMenuEntryType[]
  return menuData.find(entry => entry.text === i18n.global.t('dashboard.right_click.category.title'))!
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

describe('Dashboard/RightClick.vue set category', () => {
  test('subcategories follow their parent directly', () => {
    mountMenu('2.15.0')
    expect(categoryEntry().children!.map(entry => entry.text)).toEqual(['Movies', 'Movies/Action', 'Movies/Action/Marvel', 'Movies/Drama', 'Movies 2', 'Movies-old', 'Movies2'])
  })

  test('optional mode with the server flag on groups them too', () => {
    mountMenu('2.11.4', true)
    expect(
      categoryEntry()
        .children!.map(entry => entry.text)
        .slice(0, 4)
    ).toEqual(['Movies', 'Movies/Action', 'Movies/Action/Marvel', 'Movies/Drama'])
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
  ] as const)('%s: a plain sort on the full name', (_, webApi, flag) => {
    mountMenu(webApi, flag)
    expect(categoryEntry().children!.map(entry => entry.text)).toEqual([...NAMES].sort((a, b) => a.localeCompare(b)))
  })

  test('choosing a subcategory assigns its full name', () => {
    const { setTorrentCategory } = mountMenu('2.15.0')

    const subcategory = categoryEntry().children!.find(entry => entry.text === 'Movies/Action')!
    subcategory.action!()

    expect(setTorrentCategory).toHaveBeenCalledWith(['hash'], 'Movies/Action')
  })

  test('the entry is disabled without categories', () => {
    mountMenu('2.15.0', undefined, [])
    expect(categoryEntry().disabled).toBe(true)
  })
})
