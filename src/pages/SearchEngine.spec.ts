import { createTestingPinia } from '@pinia/testing'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import SearchEngine from './SearchEngine.vue'
import { APP_BAR_CONTENT_HEIGHT } from '@/composables'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'

const tab = {
  uniqueId: 'tab',
  id: 0,
  query: '',
  itemsPerPage: 10,
  filters: {},
  results: Array.from({ length: 25 }, (_, i) => ({ fileName: `result ${i}`, fileSize: 1, nbSeeders: 1 })),
}

async function openSecondPage(windowWidth: number, resultsTop: number) {
  window.innerWidth = windowWidth
  window.dispatchEvent(new Event('resize'))

  const wrapper = mount(SearchEngine, {
    global: {
      plugins: [createTestingPinia({ initialState: { searchEngine: { searchData: [tab] } } }), i18n, vuetify],
      stubs: { ButtonLink: true, HistoryField: true, SearchFilterBar: true },
    },
  })
  await nextTick()

  vi.spyOn(wrapper.find('.search-results-item').element, 'getBoundingClientRect').mockReturnValue({ top: resultsTop } as DOMRect)
  await wrapper.find('.v-pagination__next button').trigger('click')
  expect(wrapper.text()).toContain('result 10')
}

enableAutoUnmount(afterEach)
afterEach(() => vi.restoreAllMocks())

describe('Search engine pagination', () => {
  test.each([
    ['table', 1024],
    ['mobile list', 375],
  ])('goes back to the first result of the next page in the %s', async (_, windowWidth) => {
    const scrollBy = vi.spyOn(window, 'scrollBy').mockReturnValue()
    await openSecondPage(windowWidth, -500)
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: -500 - APP_BAR_CONTENT_HEIGHT })
  })

  test('does not move when the first result is already visible', async () => {
    const scrollBy = vi.spyOn(window, 'scrollBy').mockReturnValue()
    await openSecondPage(1024, APP_BAR_CONTENT_HEIGHT)
    expect(scrollBy).not.toHaveBeenCalled()
  })
})
