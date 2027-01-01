import { createTestingPinia } from '@pinia/testing'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import Dashboard from './Dashboard.vue'
import { TorrentState } from '@/constants/qbit'
import { DashboardDisplayMode } from '@/constants/vuetorrent'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useDashboardStore, useDialogStore, useTorrentStore, useVueTorrentStore } from '@/stores'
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

describe('Dashboard table pinning', () => {
  afterEach(() => vi.restoreAllMocks())

  test.each([
    [800, 200, true],
    [360, 200, false],
    [800, 450, false],
  ])('keeps the name visible only when opted in and it fits (%i px table, %i px name)', async (tableWidth, nameWidth, shouldPin) => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.dataset.resizableKey === 'name' ? nameWidth : tableWidth
    })
    const app = mountApp()
    const dashboard = useDashboardStore()
    const settings = useVueTorrentStore()
    dashboard.displayMode = DashboardDisplayMode.TABLE
    await syncTorrents('example')
    const pinned = '.v-data-table-column--fixed'
    expect(app.find(pinned).exists()).toBe(false)

    settings.pinTorrentName = true
    await nextTick()
    for (const multiple of [false, true]) {
      dashboard.isSelectionMultiple = multiple
      await nextTick()
      expect(app.findAll('thead th' + pinned).map(cell => cell.attributes('data-resizable-key'))).toEqual(shouldPin ? ['name'] : [])
      expect(app.findAll('tbody td' + pinned).map(cell => cell.text())).toEqual(shouldPin ? ['example'] : [])
    }

    settings.$reset()
    await nextTick()
    expect(app.find(pinned).exists()).toBe(false)
  })
})

describe('Dashboard shortcuts', () => {
  async function pressShortcuts(target: HTMLElement) {
    const push = vi.fn()
    vi.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>)
    mountApp()
    await syncTorrents('a', 'b')
    useDashboardStore().selectTorrents('a', 'b')
    const createDialog = vi.spyOn(useDialogStore(), 'createDialog').mockReturnValue('')

    document.body.append(target)
    target.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }))
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
    target.remove()
    return { push, createDialog }
  }

  test('open the search page and the delete dialog', async () => {
    const { push, createDialog } = await pressShortcuts(document.createElement('div'))
    expect(push).toHaveBeenCalledExactlyOnceWith({ name: 'searchEngine' })
    expect(createDialog).toHaveBeenCalledExactlyOnceWith(expect.anything(), { hashes: ['a', 'b'] })
  })

  test('are ignored while typing in a text field', async () => {
    const { push, createDialog } = await pressShortcuts(document.createElement('input'))
    expect(push).not.toHaveBeenCalled()
    expect(createDialog).not.toHaveBeenCalled()
  })
})
