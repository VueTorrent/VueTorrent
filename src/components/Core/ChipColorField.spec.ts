import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, test } from 'vitest'
import { VColorPicker } from 'vuetify/components/VColorPicker'
import ChipColorField from './ChipColorField.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'

let wrapper: VueWrapper | undefined

async function openDialog(color: string | null) {
  wrapper = mount(ChipColorField, {
    props: { kind: 'tag', name: 'a', modelValue: color },
    global: { plugins: [createTestingPinia(), i18n, vuetify], stubs: { VDialog: { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' } } },
  })
  await wrapper.find('.v-list-item').trigger('click')
  await flushPromises()
}

async function click(key: string) {
  const text = i18n.global.t(key)
  await wrapper!
    .findAll('button')
    .find(button => button.text() === text)!
    .trigger('click')
}

function pick(color: string) {
  wrapper!.findComponent(VColorPicker).vm.$emit('update:modelValue', color)
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

describe('Core/ChipColorField.vue', () => {
  test('applies the picked color on save', async () => {
    await openDialog(null)

    pick('#FF0000')
    expect(wrapper!.emitted('update:modelValue')).toBeUndefined()
    await click('common.save')

    expect(wrapper!.emitted('update:modelValue')).toEqual([['#FF0000']])
  })

  test('discards the picked color on cancel', async () => {
    await openDialog(null)

    pick('#FF0000')
    await click('common.cancel')

    expect(wrapper!.emitted('update:modelValue')).toBeUndefined()
  })

  test('removes the color on reset and save', async () => {
    await openDialog('#FF0000')

    await click('dialogs.chipColor.reset')
    await click('common.save')

    expect(wrapper!.emitted('update:modelValue')).toEqual([[null]])
  })
})
