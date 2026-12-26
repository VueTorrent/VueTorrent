import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { afterEach, describe, expect, test, vi } from 'vitest'
import TagFormDialog from './TagFormDialog.vue'
import ChipColorField from '@/components/Core/ChipColorField.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useChipColorStore, useTagStore } from '@/stores'

vi.mock('@/services/qbit', () => ({ default: {} }))

let wrapper: VueWrapper | undefined

async function mountDialog(isAvailable: boolean, initialTag?: string) {
  const pinia = createTestingPinia()
  setActivePinia(pinia)
  const chipColorStore = useChipColorStore()
  chipColorStore.isAvailable = isAvailable

  wrapper = mount(TagFormDialog, {
    props: { guid: 'guid', initialTag },
    global: { plugins: [pinia, i18n, vuetify], stubs: { VDialog: { template: '<div><slot /></div>' } } },
  })
  await flushPromises()
  return { chipColorStore }
}

async function submit(name: string) {
  const input = wrapper!.findAll('input[type="text"]').find(i => i.attributes('disabled') === undefined)!
  await input.setValue(name)
  await flushPromises()
  await wrapper!.find('form').trigger('keydown.enter')
  await flushPromises()
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

describe('Dialogs/TagFormDialog.vue color', () => {
  test('has no picker without the backend', async () => {
    await mountDialog(false)

    expect(wrapper!.findComponent(ChipColorField).exists()).toBe(false)
  })

  test.each([
    ['movies', 'movies'],
    [' movies, ', 'movies'],
    ['movies,tv', null],
  ])('previews the color of %j as the one of %j', async (input, name) => {
    await mountDialog(true)

    await wrapper!.find('input[type="text"]').setValue(input)

    expect(wrapper!.findComponent(ChipColorField).props('name')).toBe(name)
  })

  test.each([
    ['creating', undefined, '   '],
    ['creating', undefined, ' , '],
    ['renaming', 'old', '   '],
  ])('does not accept a blank name when %s (%j, %j)', async (_, initialTag, input) => {
    const { chipColorStore } = await mountDialog(true, initialTag)

    wrapper!.findComponent(ChipColorField).vm.$emit('update:modelValue', '#FF0000')
    await submit(input)

    expect(useTagStore().createTags).not.toHaveBeenCalled()
    expect(useTagStore().editTag).not.toHaveBeenCalled()
    expect(chipColorStore.setColor).not.toHaveBeenCalled()
  })

  test('saves no color when none was picked', async () => {
    const { chipColorStore } = await mountDialog(true)

    await submit('a')

    expect(useTagStore().createTags).toHaveBeenCalledWith(['a'])
    expect(chipColorStore.setColor).not.toHaveBeenCalled()
  })

  test('applies the picked color to every created tag', async () => {
    const { chipColorStore } = await mountDialog(true)

    wrapper!.findComponent(ChipColorField).vm.$emit('update:modelValue', '#FF0000')
    await submit('a,b')

    expect(chipColorStore.setColor).toHaveBeenCalledWith('tag', ['a', 'b'], '#FF0000')
  })
})
