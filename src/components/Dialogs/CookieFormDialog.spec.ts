import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import CookieFormDialog from './CookieFormDialog.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { Cookie } from '@/types/vuetorrent'

const mocks = vi.hoisted(() => ({ getCookies: vi.fn(() => Promise.resolve([])), setCookies: vi.fn(() => Promise.resolve()) }))

vi.mock('@/services/qbit', () => ({ default: mocks }))

let wrapper: VueWrapper | undefined

beforeEach(() => {
  vi.clearAllMocks()
  // jsdom has no ResizeObserver/visualViewport, which VOverlay needs to position the dialog.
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

describe('Dialogs/CookieFormDialog.vue', () => {
  test('keeps the picked month when the cookie expires on the 31st', async () => {
    const expirationDate = new Date(2027, 0, 31, 12, 30, 15).getTime() / 1000
    wrapper = mount(CookieFormDialog, {
      props: {
        guid: 'cookie-form-dialog',
        initialCookie: new Cookie({ domain: '.example.com', path: '/', name: 'session', value: 'abc123', expirationDate }),
      },
      global: { plugins: [createTestingPinia({ stubActions: false }), i18n, vuetify] },
      attachTo: document.body,
    })
    await flushPromises()

    wrapper.findComponent({ name: 'VDatePicker' }).vm.$emit('update:modelValue', new Date(2027, 1, 10))
    await flushPromises()
    const submit = i18n.global.t('common.submit')
    ;[...document.body.querySelectorAll('button')].find(button => button.textContent?.trim() === submit)!.click()
    await flushPromises()

    expect(mocks.setCookies).toHaveBeenCalledExactlyOnceWith([
      { domain: '.example.com', path: '/', name: 'session', value: 'abc123', expirationDate: new Date(2027, 1, 10, 12, 30, 15).getTime() / 1000 },
    ])
  })
})
