import { createTestingPinia } from '@pinia/testing'
import { enableAutoUnmount, shallowMount } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'
import Overview from './Overview.vue'
import { FilePriority } from '@/constants/qbit'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useContentStore, useDialogStore } from '@/stores'
import { TorrentFile } from '@/types/qbit/models'
import { Torrent } from '@/types/vuetorrent'

function pressShortcutsIn(target: HTMLElement) {
  shallowMount(Overview, {
    props: { torrent: { hash: 'hash' } as Torrent, isActive: true },
    global: { plugins: [createTestingPinia(), i18n, vuetify] },
  })
  useContentStore().cachedFiles = [{ name: 'file', size: 1, priority: FilePriority.NORMAL } as TorrentFile]

  document.body.append(target)
  for (const key of ['d', 's', 'f', 'Delete']) {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  }
  target.remove()
  return vi.mocked(useDialogStore().createDialog).mock.calls.map(([, props]) => props)
}

enableAutoUnmount(afterEach)

describe('Torrent overview shortcuts', () => {
  test('open their dialogs', () => {
    expect(pressShortcutsIn(document.createElement('div'))).toEqual([
      { hashes: ['hash'], mode: 'dl' },
      { hashes: ['hash'], mode: 'save' },
      { hash: 'hash', isFolder: false, oldName: 'file' },
      { hashes: ['hash'] },
    ])
  })

  test('are ignored while typing in a text field', () => {
    expect(pressShortcutsIn(document.createElement('input'))).toEqual([])
  })
})
