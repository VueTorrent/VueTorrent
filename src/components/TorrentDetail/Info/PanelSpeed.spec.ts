import { createTestingPinia } from '@pinia/testing'
import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import { h } from 'vue'
import { VExpansionPanels } from 'vuetify/components/VExpansionPanel'
import PanelSpeed from './PanelSpeed.vue'
import RawNumberTooltip from '@/components/Core/RawNumberTooltip.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { Torrent } from '@/types/vuetorrent'

vi.mock('@/services/qbit', () => ({ default: {} }))

test('shows ∞ without a raw value for a torrent without a speed limit', () => {
  const torrent = { dl_limit: 0, dlspeed: 0, up_limit: -1, upspeed: 0, globalSpeed: 0 } as Torrent
  const wrapper = mount(() => h(VExpansionPanels, { modelValue: 0 }, () => h(PanelSpeed, { torrent })), {
    global: { plugins: [createTestingPinia(), i18n, vuetify] },
  })
  const [downloadLimit, downloadSpeed, , uploadLimit] = wrapper.findAllComponents(RawNumberTooltip)

  expect(downloadLimit.text()).toBe('∞')
  expect(downloadLimit.find('.raw-number-tooltip').exists()).toBe(false)
  expect(downloadSpeed.text()).toBe('0 B/s')
  expect(downloadSpeed.find('.raw-number-tooltip').exists()).toBe(true)
  expect(uploadLimit.text()).toBe('∞')
})
