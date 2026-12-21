import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { nextTick } from 'vue'
import Navbar from './Navbar.vue'
import { ThemeMode } from '@/constants/vuetorrent'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useVueTorrentStore } from '@/stores'

function mountNavbar() {
  const pinia = createPinia()
  pinia.use(createPersistedState({ key: key => `vuetorrent_${key}`, debug: true }))
  const wrapper = mount(Navbar, {
    global: {
      plugins: [pinia, i18n, vuetify],
      stubs: {
        ActiveFilters: true,
        TopContainer: true,
        TorrentSearchbar: true,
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
