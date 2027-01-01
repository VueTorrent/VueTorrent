import { createTestingPinia } from '@pinia/testing'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'
import TorrentCreatorFormDialog from './TorrentCreatorFormDialog.vue'
import ServerPathField from '@/components/Core/ServerPathField.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useTorrentCreatorStore } from '@/stores'

async function submitWithLimit(limit: string) {
  const pinia = createTestingPinia({ stubActions: false, initialState: { app: { buildInfo: { libtorrent: '1.2.20.0' } } } })
  const createTask = vi.mocked(useTorrentCreatorStore().createTask).mockResolvedValue('task')
  const wrapper = mount(TorrentCreatorFormDialog, {
    props: { guid: 'test-guid' },
    global: { plugins: [pinia, i18n, vuetify], stubs: { VDialog: { template: '<div><slot /></div>' } } },
  })

  await wrapper.findComponent(ServerPathField).setValue('/data')
  await wrapper.find('input[min="-1"]').setValue(limit)
  await flushPromises()
  await wrapper.find('.v-card-actions button').trigger('click')

  return createTask.mock.calls.map(([params]) => params.paddedFileSizeLimit)
}

enableAutoUnmount(afterEach)

describe('Torrent creator padded file size limit', () => {
  test('is sent in bytes', async () => {
    expect(await submitWithLimit('100')).toEqual([102400])
  })

  test('can be disabled with -1', async () => {
    expect(await submitWithLimit('-1')).toEqual([-1])
  })

  test('can not be lower than -1', async () => {
    expect(await submitWithLimit('-2')).toEqual([])
  })
})
