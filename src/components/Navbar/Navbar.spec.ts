import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { mockViewportWidth, restoreViewportWidth } from '../../../tests/viewport'
import Navbar from './Navbar.vue'
import ActiveFilters from './TopWidgets/ActiveFilters.vue'
import TopContainer from './TopWidgets/TopContainer.vue'
import TorrentSearchbar from '@/components/TorrentSearchbar.vue'
import { ThemeMode } from '@/constants/vuetorrent'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useTorrentStore, useVueTorrentStore } from '@/stores'

function mountNavbar({ stubSearchbar = true } = {}) {
  const pinia = createPinia()
  pinia.use(createPersistedState({ key: key => `vuetorrent_${key}`, debug: true }))
  const wrapper = mount(Navbar, {
    attachTo: document.body,
    global: {
      plugins: [pinia, i18n, vuetify],
      stubs: {
        ActiveFilters: true,
        TopContainer: true,
        TorrentSearchbar: stubSearchbar,
        VAppBar: { template: '<div><slot /></div>' },
        VAppBarNavIcon: true,
        VSpacer: true,
      },
    },
  })
  return { wrapper, store: useVueTorrentStore(pinia) }
}

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('Navbar branding', () => {
  test('uses the existing theme colors by default and after a theme change', async () => {
    const { wrapper, store } = mountNavbar()
    const parts = wrapper.findAll('.brand-part')
    expect(parts.map(part => part.text())).toEqual(['Vue', 'Torrent'])
    expect(parts[0].classes()).toContain('text-accent')
    expect(parts.every(part => !part.attributes('style'))).toBe(true)

    store.theme.mode = ThemeMode.LIGHT
    await nextTick()
    expect(parts[0].classes()).toContain('text-accent')
    expect(parts.every(part => !part.attributes('style'))).toBe(true)
    wrapper.unmount()
  })

  test('persists custom text and colors and returns to theme colors when reset', async () => {
    const first = mountNavbar()
    first.store.uiBrandPreText = 'My'
    first.store.uiBrandPostText = 'Server'
    first.store.uiBrandPreColor = '#123456'
    first.store.uiBrandPostColor = '#abcdef'
    await nextTick()
    expect(localStorage.getItem('vuetorrent_webuiSettings')).toContain('Server')
    first.wrapper.unmount()

    const second = mountNavbar()
    const parts = second.wrapper.findAll('.brand-part')
    expect(parts.map(part => part.text())).toEqual(['My', 'Server'])
    expect(parts[0].attributes('style')).toContain('rgb(18, 52, 86)')
    expect(parts[1].attributes('style')).toContain('rgb(171, 205, 239)')

    second.store.theme.mode = ThemeMode.DARK
    await nextTick()
    expect(parts[1].attributes('style')).toContain('rgb(171, 205, 239)')

    second.store.uiBrandPreColor = null
    second.store.uiBrandPostColor = null
    await nextTick()
    expect(parts[0].classes()).toContain('text-accent')
    expect(parts.every(part => !part.attributes('style'))).toBe(true)
    second.wrapper.unmount()

    const third = mountNavbar()
    expect(third.store.uiBrandPreColor).toBeNull()
    expect(third.store.uiBrandPostColor).toBeNull()
    third.wrapper.unmount()
  })
})

describe('Navbar search field', () => {
  afterEach(restoreViewportWidth)

  test.each([
    [390, true],
    [700, false],
    [1000, false],
    [1400, true],
  ])('at %ipx wide, is in the navbar: %s', (width, expected) => {
    mockViewportWidth(width)
    const { wrapper } = mountNavbar()

    expect(wrapper.findComponent(TorrentSearchbar).exists()).toBe(expected)
    wrapper.unmount()
  })

  test('takes the whole row on phones while it is focused', async () => {
    mockViewportWidth(390)
    const { wrapper } = mountNavbar()
    const searchbar = wrapper.findComponent(TorrentSearchbar)

    searchbar.vm.$emit('update:focused', true)
    await nextTick()
    expect(wrapper.findComponent(TopContainer).exists()).toBe(false)
    expect(wrapper.findComponent(ActiveFilters).exists()).toBe(false)

    searchbar.vm.$emit('update:focused', false)
    await nextTick()
    expect(wrapper.findComponent(TopContainer).exists()).toBe(true)
    expect(wrapper.findComponent(ActiveFilters).exists()).toBe(true)
    wrapper.unmount()
  })

  test('expands and clears the real search field on phones', async () => {
    mockViewportWidth(390)
    const { wrapper } = mountNavbar({ stubSearchbar: false })
    const torrentStore = useTorrentStore()
    torrentStore.textFilter = 'movie'
    const input = wrapper.get<HTMLInputElement>('#searchInput')

    input.element.focus()
    await nextTick()
    expect(wrapper.findComponent(TopContainer).exists()).toBe(false)

    await wrapper.get('.v-field__clearable .v-icon').trigger('click')
    expect(torrentStore.textFilter).toBe('')

    input.element.blur()
    await nextTick()
    expect(wrapper.findComponent(TopContainer).exists()).toBe(true)
    wrapper.unmount()
  })

  test('keeps the actions on wide screens while it is focused', async () => {
    mockViewportWidth(1400)
    const { wrapper } = mountNavbar()

    wrapper.findComponent(TorrentSearchbar).vm.$emit('update:focused', true)
    await nextTick()
    expect(wrapper.findComponent(TopContainer).exists()).toBe(true)
    wrapper.unmount()
  })

  test('brings the actions back after rotating a phone with the field focused', async () => {
    mockViewportWidth(390)
    const { wrapper } = mountNavbar()
    wrapper.findComponent(TorrentSearchbar).vm.$emit('update:focused', true)

    mockViewportWidth(844)
    await nextTick()
    mockViewportWidth(390)
    await nextTick()
    expect(wrapper.findComponent(TopContainer).exists()).toBe(true)
    wrapper.unmount()
  })
})
