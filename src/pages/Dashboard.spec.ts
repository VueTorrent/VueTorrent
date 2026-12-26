import { createTestingPinia } from '@pinia/testing'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test } from 'vitest'
import { h, nextTick } from 'vue'
import Dashboard from './Dashboard.vue'
import { TorrentState } from '@/constants/qbit'
import { DashboardDisplayMode } from '@/constants/vuetorrent'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useDashboardStore, useTorrentStore } from '@/stores'
import { RawQbitTorrent } from '@/types/qbit/models'

function mountApp() {
  return mount((props: { isDashboardOpen: boolean }) => (props.isDashboardOpen ? h(Dashboard) : h('div')), {
    props: { isDashboardOpen: true },
    attachTo: document.body,
    global: {
      plugins: [createTestingPinia({ stubActions: false }), i18n, vuetify],
      stubs: { Toolbar: true, TRC: true, ListTorrent: true, GridTorrent: true, TableTorrent: true },
    },
  })
}

function syncTorrents(...hashes: string[]) {
  useTorrentStore().syncFromMaindata(
    true,
    hashes.map<[string, RawQbitTorrent]>(hash => [hash, { name: hash, state: TorrentState.UPLOADING, tags: '', ratio: 0, tracker: '', size: 1 } as RawQbitTorrent])
  )
  return nextTick()
}

enableAutoUnmount(afterEach)

describe('Dashboard scroll position', () => {
  test.each([
    [DashboardDisplayMode.LIST, '#torrentList'],
    [DashboardDisplayMode.GRID, '#torrentList'],
    [DashboardDisplayMode.TABLE, '#torrentList .v-table__wrapper'],
  ])('is kept when coming back to the %s view', async (displayMode, scrollContainer) => {
    const app = mountApp()
    useDashboardStore().displayMode = displayMode
    await syncTorrents('a', 'b')
    app.find(scrollContainer).element.scrollTop = 120

    await app.setProps({ isDashboardOpen: false })
    expect(app.find('#torrentList').exists()).toBe(false)

    await app.setProps({ isDashboardOpen: true })
    expect(app.find(scrollContainer).element.scrollTop).toBe(120)
  })
})
