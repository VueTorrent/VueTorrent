import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import AddTorrentDialog from './AddTorrentDialog.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAddTorrentStore, usePreferenceStore, useTorrentStore } from '@/stores'

vi.mock('@/services/qbit', () => ({ default: {} }))
vi.mock('@/stores/vuetorrent', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useVueTorrentStore: defineStore('vuetorrent', () => ({ useBinarySize: ref(false), useEmojiState: ref(false), reduceMotion: ref(true) })) }
})

let wrapper: VueWrapper | undefined

async function mountDialog(urls: string, category?: string) {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  usePreferenceStore().preferences = { save_path: '/downloads' } as never
  const store = useAddTorrentStore()
  const addTorrents = vi.spyOn(useTorrentStore(), 'addTorrents').mockResolvedValue(undefined)

  wrapper = mount(AddTorrentDialog, {
    props: { guid: 'add-dialog' },
    global: { plugins: [pinia, i18n, vuetify], stubs: { AddTorrentParamsForm: true, HistoryField: true } },
    attachTo: document.body,
  })

  // The dialog fills the form with the defaults when it opens.
  store.urls = urls
  store.addTorrentParams.category = category
  await flushPromises()
  return { store, addTorrents }
}

function submitButton() {
  return [...document.body.querySelectorAll('button')].find(button => button.textContent?.trim() === i18n.global.t('dialogs.add.submit'))!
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

describe('Dialogs/AddTorrentDialog.vue submit with a category', () => {
  test.each([undefined, 'Movies', 'Movies/Action'])('can be submitted with the category %j', async category => {
    await mountDialog('magnet:?xt=urn:btih:' + 'a'.repeat(40), category)

    expect(submitButton().disabled).toBe(false)
  })

  test.each(['Movies/', '/Movies', 'a//b', 'a\\b'])('cannot be submitted with the category %j', async category => {
    const { addTorrents } = await mountDialog('magnet:?xt=urn:btih:' + 'a'.repeat(40), category)

    expect(submitButton().disabled).toBe(true)
    submitButton().click()
    await flushPromises()
    expect(addTorrents).not.toHaveBeenCalled()
  })

  test('can be submitted again once the category is fixed', async () => {
    const { store } = await mountDialog('magnet:?xt=urn:btih:' + 'a'.repeat(40), 'Movies/')
    expect(submitButton().disabled).toBe(true)

    store.addTorrentParams.category = 'Movies/Action'
    await flushPromises()

    expect(submitButton().disabled).toBe(false)
  })

  test('still needs a torrent to submit, with a valid category', async () => {
    await mountDialog('', 'Movies/Action')

    expect(submitButton().disabled).toBe(true)
  })
})
