import { createTestingPinia } from '@pinia/testing'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'
import MoveTorrentFileDialog from './MoveTorrentFileDialog.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'

vi.mock('@/services/qbit', () => ({ default: {} }))

enableAutoUnmount(afterEach)

describe('Dialogs/MoveTorrentFileDialog.vue', () => {
  test.each([
    ['dir/movie.mkv', 'movie'],
    ['movie.mkv', 'movie'],
    ['dir/README', 'README'],
    ['Movie.2024.1080p/README', 'README'],
    ['dir/.nomedia', '.nomedia'],
  ])('selects the file name of %j without its extension', async (oldName, selected) => {
    const wrapper = mount(MoveTorrentFileDialog, {
      props: { guid: 'guid', hash: 'hash', isFolder: false, oldName },
      global: { plugins: [createTestingPinia(), i18n, vuetify], stubs: { VDialog: { template: '<div><slot /></div>' } } },
    })
    await flushPromises()

    const input = wrapper.find<HTMLInputElement>('input:not([disabled])').element
    expect(input.value.slice(input.selectionStart!, input.selectionEnd!)).toBe(selected)
  })
})
