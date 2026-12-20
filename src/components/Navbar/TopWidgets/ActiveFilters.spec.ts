import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import ActiveFilters from './ActiveFilters.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useTorrentStore } from '@/stores'

vi.mock('@/services/qbit', () => ({ default: {} }))

let wrapper: VueWrapper | undefined

function t(key: string, named?: Record<string, unknown> | number) {
  return typeof named === 'number' ? i18n.global.t(key, named) : i18n.global.t(key, named ?? {})
}

function mountFilters() {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  const torrents = useTorrentStore()
  wrapper = mount(ActiveFilters, { global: { plugins: [pinia, i18n, vuetify] }, attachTo: document.body })
  return torrents
}

async function openMenu() {
  await wrapper!.find('.v-chip').trigger('mouseenter')
  await flushPromises()
}

function menuChips() {
  return [...document.body.querySelectorAll('.v-overlay-container .v-chip')].map(chip => ({
    text: chip.textContent?.replace(/\s+/g, ' ').trim(),
    icon: [...chip.querySelectorAll('.v-icon')].map(icon => [...icon.classList].find(c => c.startsWith('mdi-') && c !== 'mdi')).find(Boolean),
  }))
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal('visualViewport', { addEventListener: () => {}, removeEventListener: () => {}, width: 1024, height: 768 })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('ActiveFilters.vue category filter', () => {
  test('shows nothing without a filter', () => {
    mountFilters()
    expect(wrapper!.find('.v-chip').exists()).toBe(false)
  })

  test('a category exclude alone counts as an active filter', async () => {
    const torrents = mountFilters()
    torrents.categoryFilterExclude = ['tv/old']
    await flushPromises()

    expect(wrapper!.find('.v-chip').text()).toBe(t('navbar.top.active_filters.menu_label', 1))
  })

  test('a single include is shown with a plus icon', async () => {
    const torrents = mountFilters()
    torrents.categoryFilterInclude = ['tv']
    await flushPromises()
    await openMenu()

    expect(menuChips()).toEqual([{ text: t('navbar.top.active_filters.category', { value: 'tv' }), icon: 'mdi-filter-plus' }])
  })

  test('a single exclude is shown with a minus icon', async () => {
    const torrents = mountFilters()
    torrents.categoryFilterExclude = ['tv/old']
    await flushPromises()
    await openMenu()

    expect(menuChips()).toEqual([{ text: t('navbar.top.active_filters.category', { value: 'tv/old' }), icon: 'mdi-filter-minus' }])
  })

  test('uncategorized is labelled', async () => {
    const torrents = mountFilters()
    torrents.categoryFilterInclude = ['']
    await flushPromises()
    await openMenu()

    expect(menuChips()[0].text).toBe(t('navbar.top.active_filters.category', { value: t('navbar.side.filters.category.empty') }))
  })

  test('several states are summarized in one chip', async () => {
    const torrents = mountFilters()
    torrents.categoryFilterInclude = ['tv']
    torrents.categoryFilterExclude = ['tv/old']
    await flushPromises()
    await openMenu()

    expect(menuChips()).toEqual([{ text: t('navbar.top.active_filters.multiple_category', 2), icon: 'mdi-filter' }])
  })

  test('a disabled category filter shows the off icon', async () => {
    const torrents = mountFilters()
    torrents.categoryFilterExclude = ['tv/old']
    torrents.isCategoryFilterActive = false
    await flushPromises()
    await openMenu()

    expect(menuChips()[0].icon).toBe('mdi-filter-off')
  })

  test('clicking the chip toggles the filter and closing it clears both lists', async () => {
    const torrents = mountFilters()
    torrents.categoryFilterInclude = ['tv']
    torrents.categoryFilterExclude = ['tv/old']
    await flushPromises()
    await openMenu()

    const chip = document.body.querySelector('.v-overlay-container .v-chip') as HTMLElement
    chip.click()
    await flushPromises()
    expect(torrents.isCategoryFilterActive).toBe(false)

    ;(document.body.querySelector('.v-overlay-container .v-chip__close') as HTMLElement).click()
    await flushPromises()
    expect(torrents.categoryFilterInclude).toEqual([])
    expect(torrents.categoryFilterExclude).toEqual([])
  })
})
