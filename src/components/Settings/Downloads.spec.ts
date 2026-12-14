import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import Downloads from './Downloads.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { usePreferenceStore } from '@/stores'

vi.mock('@/services/qbit', () => ({
  default: { getDirectoryContent: vi.fn().mockResolvedValue([]) },
}))

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
)

function mountDownloads(preferences: Record<string, unknown>) {
  const store = usePreferenceStore()
  store.preferences = preferences as never
  return mount(Downloads, {
    global: { plugins: [i18n, vuetify] },
    attachTo: document.body,
  })
}

describe('Downloads settings', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  test('mounts when qBittorrent 5.3 omits export_dir and export_dir_fin', () => {
    expect(() => mountDownloads({ scan_dirs: {} })).not.toThrow()
  })

  test('enables the export dir checkbox when export_dir is set', () => {
    const wrapper = mountDownloads({ scan_dirs: {}, export_dir: '/exports', export_dir_fin: '' })
    const boxes = wrapper.findAll<HTMLInputElement>('input[type="checkbox"]')
    expect(boxes.some(b => b.element.checked)).toBe(true)
  })
})
