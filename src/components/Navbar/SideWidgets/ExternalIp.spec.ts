import { createTestingPinia } from '@pinia/testing'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { reactive } from 'vue'
import ExternalIp from './ExternalIp.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'

const externalIpStore = reactive<{ externalIp?: string; externalIpV6?: string; geoDetails: string | null; ispDetails: string | null }>({
  externalIp: undefined,
  externalIpV6: undefined,
  geoDetails: null,
  ispDetails: null,
})
const vueTorrentStore = reactive({ fetchExternalIpInfo: false, useEmojiState: false })

vi.mock('@/stores', () => ({
  useExternalIpStore: () => externalIpStore,
  useVueTorrentStore: () => vueTorrentStore,
}))

function mountWidget() {
  return mount(ExternalIp, { global: { plugins: [createTestingPinia(), i18n, vuetify] } })
}

describe('ExternalIp.vue', () => {
  beforeEach(() => {
    Object.assign(externalIpStore, { externalIp: undefined, externalIpV6: undefined, geoDetails: null, ispDetails: null })
    Object.assign(vueTorrentStore, { fetchExternalIpInfo: false })
  })

  test('shows the IPv4 address and the location', () => {
    vueTorrentStore.fetchExternalIpInfo = true
    externalIpStore.externalIp = '203.0.113.42'
    externalIpStore.geoDetails = 'Prague, Praha, CZ'

    const text = mountWidget().text()

    expect(text).toContain('203.0.113.42')
    expect(text).toContain('Prague, Praha, CZ')
  })

  test('shows both addresses on a dual-stack host', () => {
    externalIpStore.externalIp = '203.0.113.42'
    externalIpStore.externalIpV6 = '2001:db8::1'

    const text = mountWidget().text()

    expect(text).toContain('203.0.113.42')
    expect(text).toContain('2001:db8::1')
  })

  test('shows only the IPv6 address when there is no IPv4 address', () => {
    externalIpStore.externalIpV6 = '2001:db8::1'

    expect(mountWidget().text()).toContain('2001:db8::1')
  })

  test('shows a dash when no address is known', () => {
    expect(mountWidget().text()).toContain('-')
    expect(mountWidget().text()).not.toContain(i18n.global.t('dialogs.connectionStatus.noExternalIp'))
  })

  test('says fetching is disabled instead of a location', () => {
    externalIpStore.geoDetails = 'Prague, Praha, CZ'

    const text = mountWidget().text()

    expect(text).toContain(i18n.global.t('dialogs.connectionStatus.fetch_disabled'))
    expect(text).not.toContain('Prague')
  })

  test('shows a dash when the location lookup failed', () => {
    vueTorrentStore.fetchExternalIpInfo = true
    externalIpStore.externalIp = '203.0.113.42'

    const text = mountWidget().text()

    expect(text).not.toContain(i18n.global.t('dialogs.connectionStatus.fetch_geo_failed'))
    expect(text).toMatch(/203\.0\.113\.42\s*-/)
  })
})
