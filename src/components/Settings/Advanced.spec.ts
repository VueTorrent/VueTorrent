import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { VTextField } from 'vuetify/components'
import Advanced from './Advanced.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAppStore, usePreferenceStore } from '@/stores'
import type AppPreferences from '@/types/qbit/models/AppPreferences'

vi.mock('@/services/qbit', () => ({
  default: {
    getNetworkInterfaces: vi.fn().mockResolvedValue([]),
    getAddresses: vi.fn().mockResolvedValue([]),
  },
}))

const MIB = 1024 * 1024

const fields = [
  { key: 'torrent_file_size_limit', label: 'settings.advanced.qbittorrent.torrentFileSizeLimit', unit: MIB, shown: '100' },
  { key: 'disk_queue_size', label: 'settings.advanced.libtorrent.disk.diskQueueSize', unit: 1024, shown: '1024' },
  { key: 'socket_send_buffer_size', label: 'settings.advanced.libtorrent.socketSendBufferSize', unit: 1024, shown: '1.5' },
  { key: 'socket_receive_buffer_size', label: 'settings.advanced.libtorrent.socketReceiveBufferSize', unit: 1024, shown: '0' },
] as const

function serverPrefs() {
  return {
    torrent_file_size_limit: 100 * MIB,
    disk_queue_size: MIB,
    socket_send_buffer_size: 1536,
    socket_receive_buffer_size: 0,
    current_network_interface: '',
  } as AppPreferences
}

function mountAdvanced() {
  const store = usePreferenceStore()
  store.preferences = serverPrefs()
  store.draft = serverPrefs()
  const wrapper = mount(Advanced, { global: { plugins: [i18n, vuetify] } })
  function input(label: string) {
    const field = wrapper.findAllComponents(VTextField).find(f => f.props('label') === i18n.global.t(label))!
    return field.find<HTMLInputElement>('input')
  }
  return { store, input }
}

describe('Settings/Advanced.vue size preferences', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAppStore().version = '5.0.0'
  })

  test.each(fields)('shows $key in its larger unit', ({ label, shown }) => {
    const { input } = mountAdvanced()
    expect(input(label).element.value).toBe(shown)
  })

  test.each(fields)('stores $key in bytes and leaves the other preferences alone', async ({ key, label, unit }) => {
    const { store, input } = mountAdvanced()
    await input(label).setValue('7')
    expect(store.draft).toEqual({ ...serverPrefs(), [key]: 7 * unit })
  })

  test.each(fields)('stores 0 for $key when the field is emptied', async ({ key, label }) => {
    const { store, input } = mountAdvanced()
    await input(label).setValue('')
    expect(store.draft![key]).toBe(0)
  })

  test('follows a replaced draft', async () => {
    const { store, input } = mountAdvanced()
    store.draft = { ...serverPrefs(), disk_queue_size: 3072 }
    await nextTick()
    expect(input(fields[1].label).element.value).toBe('3')
  })
})
