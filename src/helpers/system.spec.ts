import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test } from 'vitest'
import { Component } from 'vue'
import { VAutocomplete, VCheckbox, VSelect, VTextarea, VTextField } from 'vuetify/components'
import { isTyping } from './system'
import vuetify from '@/plugins/vuetify'

function pressKeyIn(component: Component) {
  const wrapper = mount(component, { global: { plugins: [vuetify] } })
  const event = new KeyboardEvent('keydown', { key: 'd' })
  wrapper.find('input:not([type="hidden"]), textarea').element.dispatchEvent(event)
  return event
}

enableAutoUnmount(afterEach)

describe('isTyping', () => {
  test.each([
    ['v-text-field', VTextField],
    ['v-textarea', VTextarea],
    ['v-autocomplete', VAutocomplete],
  ])('is true in a %s', (_, component) => {
    expect(isTyping(pressKeyIn(component))).toBe(true)
  })

  test.each([
    ['v-select', VSelect],
    ['v-checkbox', VCheckbox],
  ])('is false in a %s', (_, component) => {
    expect(isTyping(pressKeyIn(component))).toBe(false)
  })

  test('is false outside of a field', () => {
    const event = new KeyboardEvent('keydown', { key: 'd' })
    document.dispatchEvent(event)
    expect(isTyping(event)).toBe(false)
  })
})
