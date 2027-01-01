import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { VTextField } from 'vuetify/components'
import Speed from './Speed.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { usePreferenceStore } from '@/stores'
import type AppPreferences from '@/types/qbit/models/AppPreferences'

const fields = [
  { key: 'up_limit', index: 0 },
  { key: 'dl_limit', index: 1 },
  { key: 'alt_up_limit', index: 2 },
  { key: 'alt_dl_limit', index: 3 },
] as const

function serverPrefs() {
  return { up_limit: 10240, dl_limit: 20480, alt_up_limit: 1536, alt_dl_limit: 0 } as AppPreferences
}

function mountSpeed() {
  const store = usePreferenceStore()
  store.preferences = serverPrefs()
  store.draft = serverPrefs()
  const wrapper = mount(Speed, { global: { plugins: [i18n, vuetify] } })
  function input(index: number) {
    const rateFields = wrapper.findAllComponents(VTextField).filter(f => f.props('suffix') === 'kiB/s')
    return rateFields[index].find<HTMLInputElement>('input')
  }
  return { store, input }
}

describe('Settings/Speed.vue rate limits', () => {
  beforeEach(() => setActivePinia(createPinia()))

  test('shows the byte limits in kiB/s', () => {
    const { input } = mountSpeed()
    expect(fields.map(f => input(f.index).element.value)).toEqual(['10', '20', '1.5', '0'])
  })

  test.each(fields)('stores $key in bytes and leaves the other limits alone', async ({ key, index }) => {
    const { store, input } = mountSpeed()
    await input(index).setValue('100')
    expect(store.draft).toEqual({ ...serverPrefs(), [key]: 102400 })
  })

  test.each([
    ['2.5', 2560],
    ['', 0],
    ['abc', Number.NaN],
  ])('converts the typed text %j to %d bytes', async (text, bytes) => {
    const { store, input } = mountSpeed()
    await input(0).setValue(text)
    expect(store.draft!.up_limit).toBe(bytes)
  })

  test('follows a replaced draft', async () => {
    const { store, input } = mountSpeed()
    store.draft = { ...serverPrefs(), up_limit: 3072 }
    await nextTick()
    expect(input(0).element.value).toBe('3')
  })
})
