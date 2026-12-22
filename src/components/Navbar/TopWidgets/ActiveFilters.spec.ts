import { createTestingPinia } from '@pinia/testing'
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import ActiveFilterGroup from './ActiveFilterGroup.vue'
import ActiveFilters from './ActiveFilters.vue'
import { TorrentState, TrackerSpecialFilter } from '@/constants/vuetorrent'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useTorrentStore } from '@/stores'

function setup() {
  const pinia = createTestingPinia({ stubActions: false })
  const wrapper = mount(ActiveFilters, {
    global: {
      plugins: [pinia, i18n, vuetify],
      stubs: {
        VMenu: { template: '<div><slot name="activator" :props="{}" /><slot /></div>' },
      },
    },
  })
  const store = useTorrentStore(pinia)
  return { wrapper, store }
}

describe('ActiveFilters individual entries', () => {
  test('removes one excluded category while keeping the included categories', async () => {
    const { wrapper, store } = setup()
    store.categoryFilterInclude = ['Movies', 'TV']
    store.categoryFilterExclude = ['Other']
    await wrapper.vm.$nextTick()

    await wrapper.get('[aria-label="Disable: Other"]').trigger('click')

    expect(store.categoryFilterInclude).toEqual(['Movies', 'TV'])
    expect(store.categoryFilterExclude).toEqual([])
    expect(store.isCategoryFilterActive).toBe(true)
    expect(wrapper.text()).toContain('Category filter: 2 active')
    wrapper.unmount()
  })

  test('removes a tag from a disabled group without enabling it', async () => {
    const { wrapper, store } = setup()
    store.tagFilterInclude = ['important']
    store.tagFilterExclude = [null]
    store.isTagFilterActive = false
    await wrapper.vm.$nextTick()

    await wrapper.get('[aria-label="Disable: (Untagged)"]').trigger('click')

    expect(store.tagFilterInclude).toEqual(['important'])
    expect(store.tagFilterExclude).toEqual([])
    expect(store.isTagFilterActive).toBe(false)
    wrapper.unmount()
  })

  test('removes a tracker status without clearing hostname filters', async () => {
    const { wrapper, store } = setup()
    store.trackerFilterInclude = ['example.com', TrackerSpecialFilter.UNTRACKED]
    store.trackerFilterExclude = ['other.example.com']
    await wrapper.vm.$nextTick()

    await wrapper.get('[aria-label="Disable: (Untracked)"]').trigger('click')

    expect(store.trackerFilterInclude).toEqual(['example.com'])
    expect(store.trackerFilterExclude).toEqual(['other.example.com'])
    wrapper.unmount()
  })

  test('removes one status from the status group', async () => {
    const { wrapper, store } = setup()
    store.statusFilter = [TorrentState.UPLOADING, TorrentState.DOWNLOADING]
    await wrapper.vm.$nextTick()

    await wrapper.get('[aria-label^="Disable: "][aria-label$="Uploading"]').trigger('click')

    expect(store.statusFilter).toEqual([TorrentState.DOWNLOADING])
    wrapper.unmount()
  })

  test('keeps whole-group toggle and reset controls', async () => {
    const { wrapper, store } = setup()
    store.categoryFilterInclude = ['Movies', 'TV']
    await wrapper.vm.$nextTick()

    const group = wrapper.findComponent(ActiveFilterGroup)
    await group.get('.v-chip').trigger('click')
    expect(store.isCategoryFilterActive).toBe(false)
    expect(store.categoryFilterInclude).toEqual(['Movies', 'TV'])
    await group.get('.v-chip__close').trigger('click')
    expect(store.categoryFilterInclude).toEqual([])
    wrapper.unmount()
  })
})
