import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { VCheckbox, VCombobox } from 'vuetify/components'
import AddTorrentDialog from './AddTorrentDialog.vue'
import AddTorrentParamsForm from './AddTorrentParamsForm.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAddTorrentStore, useAppStore, useCategoryStore } from '@/stores'
import { AddTorrentParams } from '@/types/qbit/models'

const DEFAULT_SAVE_PATH = '/downloads'
const TV_SAVE_PATH = '/media/tv'
const MUSIC_SAVE_PATH = '/media/music'
const TYPED_SAVE_PATH = '/downloads/special'

describe('AddTorrentParamsForm.vue', () => {
  let pinia: ReturnType<typeof createTestingPinia>

  beforeEach(() => {
    pinia = createTestingPinia({
      stubActions: false,
      initialState: {
        preferences: { preferences: { save_path: DEFAULT_SAVE_PATH } },
      },
    })
    useCategoryStore().syncFromMaindata(true, [
      ['TV', { name: 'TV', savePath: TV_SAVE_PATH }],
      ['Music', { name: 'Music', savePath: MUSIC_SAVE_PATH }],
      ['Default', { name: 'Default', savePath: DEFAULT_SAVE_PATH }],
    ])
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  function mountForm(initial: AddTorrentParams = {}, form = reactive<AddTorrentParams>({ save_path: DEFAULT_SAVE_PATH, use_auto_tmm: false, ...initial })) {
    const wrapper = mount(AddTorrentParamsForm, {
      props: { modelValue: form },
      global: { plugins: [pinia, i18n, vuetify] },
    })
    const categoryField = wrapper.findAllComponents(VCombobox).find(c => c.props('autocomplete') === 'categories')!
    const automaticField = wrapper.findAllComponents(VCheckbox).find(c => c.props('label') === i18n.global.t('dialogs.add.params.use_auto_tmm'))!
    const savePathInput = wrapper.findComponent({ ref: 'savePathField' }).find('input:not([type="hidden"])')
    return { form, categoryField, automaticField, savePathInput }
  }

  it('keeps a typed save path when the category changes with ATM off', async () => {
    const { form, categoryField, savePathInput } = mountForm({ category: 'TV', save_path: TV_SAVE_PATH })
    await savePathInput.setValue(TYPED_SAVE_PATH)
    expect(form.save_path).toBe(TYPED_SAVE_PATH)

    await categoryField.setValue('Music')
    expect(form.category).toBe('Music')
    expect(form.save_path).toBe(TYPED_SAVE_PATH)
  })

  it('keeps a typed save path when the category is cleared with ATM off', async () => {
    const { form, categoryField, savePathInput } = mountForm({ category: 'TV', save_path: TV_SAVE_PATH })
    await savePathInput.setValue(TYPED_SAVE_PATH)

    await categoryField.setValue(null)
    expect(form.category).toBeUndefined()
    expect(form.save_path).toBe(TYPED_SAVE_PATH)
  })

  it('fills in the category save path when nothing was typed', async () => {
    const { form, categoryField } = mountForm()

    await categoryField.setValue('TV')
    expect(form.save_path).toBe(TV_SAVE_PATH)

    await categoryField.setValue('Music')
    expect(form.save_path).toBe(MUSIC_SAVE_PATH)
  })

  it('follows the category save path with ATM on, even after typing', async () => {
    const { form, categoryField, savePathInput } = mountForm()
    await savePathInput.setValue(TYPED_SAVE_PATH)
    form.use_auto_tmm = true

    await categoryField.setValue('Music')
    expect(form.save_path).toBe(MUSIC_SAVE_PATH)
  })

  it('keeps a category save path after switching from automatic to manual mode', async () => {
    const { form, categoryField, automaticField } = mountForm({ use_auto_tmm: true })
    await categoryField.setValue('TV')
    expect(form.save_path).toBe(TV_SAVE_PATH)

    await automaticField.setValue(false)
    await categoryField.setValue('Music')
    expect(form.save_path).toBe(TV_SAVE_PATH)
    await categoryField.setValue(null)
    expect(form.save_path).toBe(TV_SAVE_PATH)
  })

  it('uses the latest automatic path after switching modes again', async () => {
    const { form, categoryField, automaticField, savePathInput } = mountForm()
    await savePathInput.setValue(TYPED_SAVE_PATH)
    form.use_auto_tmm = true
    await categoryField.setValue('Music')
    expect(form.save_path).toBe(MUSIC_SAVE_PATH)

    await automaticField.setValue(false)
    await categoryField.setValue('TV')
    expect(form.save_path).toBe(MUSIC_SAVE_PATH)
    await savePathInput.setValue('')
    await categoryField.setValue('Music')
    expect(form.save_path).toBe(MUSIC_SAVE_PATH)
  })

  it('continues to fill category paths after disabling automatic mode without a category', async () => {
    const { form, categoryField, automaticField } = mountForm({ use_auto_tmm: true })
    await automaticField.setValue(false)
    await categoryField.setValue('TV')
    expect(form.save_path).toBe(TV_SAVE_PATH)
  })

  it('preserves a category path even when it equals the default path', async () => {
    const { form, categoryField, automaticField } = mountForm({ use_auto_tmm: true })
    await categoryField.setValue('Default')
    await automaticField.setValue(false)
    await categoryField.setValue('Music')
    expect(form.save_path).toBe(DEFAULT_SAVE_PATH)
  })

  it.each(['TV/Episodes', 'TV/New'])('preserves the inherited path for %s when switching to manual mode', async name => {
    useAppStore().webApiVersion = '2.15.0'
    useCategoryStore().syncFromMaindata(false, [['TV/Episodes', { name: 'TV/Episodes', savePath: '' }]])
    const { form, categoryField, automaticField } = mountForm({ use_auto_tmm: true })
    await categoryField.setValue(name)
    const inheritedPath = `${TV_SAVE_PATH}/${name.split('/')[1]}`
    expect(form.save_path).toBe(inheritedPath)
    await automaticField.setValue(false)
    await categoryField.setValue('Music')
    expect(form.save_path).toBe(inheritedPath)
  })

  it('does not mark the default path as edited when the form is reset', async () => {
    const store = useAddTorrentStore()
    store.resetForm()
    const { form, categoryField, automaticField } = mountForm({}, store.addTorrentParams)
    await automaticField.setValue(true)
    store.resetForm()
    await categoryField.setValue('TV')
    expect(form.save_path).toBe(TV_SAVE_PATH)
  })

  it('clears the preserved category path when the add dialog is reset', async () => {
    vi.stubGlobal('visualViewport', { addEventListener: () => {}, removeEventListener: () => {}, width: 1024, height: 768 })
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    const store = useAddTorrentStore()
    const wrapper = mount(AddTorrentDialog, {
      props: { guid: 'add-torrent' },
      global: { plugins: [pinia, i18n, vuetify], stubs: { teleport: true } },
      attachTo: document.body,
    })
    await flushPromises()
    const categoryField = wrapper.findAllComponents(VCombobox).find(c => c.props('autocomplete') === 'categories')!
    const automaticField = wrapper.findAllComponents(VCheckbox).find(c => c.props('label') === i18n.global.t('dialogs.add.params.use_auto_tmm'))!
    await automaticField.setValue(true)
    await categoryField.setValue('TV')
    await automaticField.setValue(false)
    const resetButton = wrapper.findAll('button').find(button => button.text() === i18n.global.t('dialogs.add.reset_form'))!
    await resetButton.trigger('click')
    await categoryField.setValue('Music')
    expect(store.addTorrentParams.save_path).toBe(MUSIC_SAVE_PATH)
    wrapper.unmount()
  })

  it('fills in the category save path again after the typed path is cleared', async () => {
    const { form, categoryField, savePathInput } = mountForm()
    await savePathInput.setValue(TYPED_SAVE_PATH)
    await savePathInput.setValue('')

    await categoryField.setValue('Music')
    expect(form.save_path).toBe(MUSIC_SAVE_PATH)
  })
})
