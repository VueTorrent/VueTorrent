import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { reactive } from 'vue'
import { VCombobox } from 'vuetify/components'
import AddTorrentParamsForm from './AddTorrentParamsForm.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAppStore, useCategoryStore, usePreferenceStore } from '@/stores'
import { AddTorrentParams } from '@/types/qbit/models'

vi.mock('@/services/qbit', () => ({ default: {} }))

const CATEGORIES: Record<string, string> = {
  'Movies/Action': '',
  'Movies-old': '',
  Movies: '/data/movies',
  'Movies 2': '',
  'Movies/Action/Marvel': '',
  Movies2: '',
  'Movies/Drama': '',
  Abs: '/abs',
  'Abs/Child': '',
  Rel: 'relative',
  Music: '',
}

let wrapper: VueWrapper | undefined

function mountForm(webApiVersion: string, flag?: boolean) {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  useAppStore().webApiVersion = webApiVersion
  usePreferenceStore().preferences = { save_path: '/downloads' } as never
  const categoryStore = useCategoryStore()
  categoryStore.serverUseSubcategories = flag
  categoryStore.syncFromMaindata(
    true,
    Object.entries(CATEGORIES).map(([name, savePath]) => [name, { name, savePath }])
  )

  const form = reactive({ save_path: '/downloads' }) as AddTorrentParams
  wrapper = mount(AddTorrentParamsForm, {
    props: { modelValue: form },
    global: { plugins: [pinia, i18n, vuetify], stubs: { ServerPathField: true } },
  })
  return form
}

function categoryCombobox() {
  const label = i18n.global.t('dialogs.add.params.category')
  return wrapper!.findAllComponents({ name: 'VCombobox' }).find(c => c.props('label') === label)!
}

async function chooseCategory(name: string | undefined) {
  categoryCombobox().vm.$emit('update:modelValue', name)
  await flushPromises()
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
})

describe('Dialogs/AddTorrentParamsForm.vue category list', () => {
  const names = Object.keys(CATEGORIES)

  test('subcategories follow their parent directly', () => {
    mountForm('2.15.0')
    expect(categoryCombobox().props('items')).toEqual([
      'Abs',
      'Abs/Child',
      'Movies',
      'Movies/Action',
      'Movies/Action/Marvel',
      'Movies/Drama',
      'Movies 2',
      'Movies-old',
      'Movies2',
      'Music',
      'Rel',
    ])
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
  ] as const)('%s: a plain sort on the full name', (_, webApi, flag) => {
    mountForm(webApi, flag)
    expect(categoryCombobox().props('items')).toEqual([...names].sort((a, b) => a.localeCompare(b)))
  })
})

describe('Dialogs/AddTorrentParamsForm.vue save path of the chosen category', () => {
  test('a category with its own path uses it', async () => {
    const form = mountForm('2.15.0')
    await chooseCategory('Movies')
    expect(form.save_path).toBe('/data/movies')
  })

  test('a subcategory without a path of its own follows its parent', async () => {
    const form = mountForm('2.15.0')

    await chooseCategory('Movies/Drama')
    expect(form.save_path).toBe('/data/movies/Drama')

    await chooseCategory('Movies/Action/Marvel')
    expect(form.save_path).toBe('/data/movies/Action/Marvel')

    await chooseCategory('Abs/Child')
    expect(form.save_path).toBe('/abs/Child')
  })

  test('a category without any path is its name under the default save path', async () => {
    const form = mountForm('2.15.0')
    await chooseCategory('Music')
    expect(form.save_path).toBe('/downloads/Music')
  })

  test('the path of a subcategory changes with each choice, and clearing the category restores the default', async () => {
    const form = mountForm('2.15.0')

    await chooseCategory('Movies/Drama')
    await chooseCategory('Music')
    expect(form.save_path).toBe('/downloads/Music')

    await chooseCategory(undefined)
    expect(form.save_path).toBe('/downloads')
  })

  test('optional mode with the server flag on follows the parent too', async () => {
    const form = mountForm('2.11.4', true)
    await chooseCategory('Movies/Drama')
    expect(form.save_path).toBe('/data/movies/Drama')
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
  ] as const)('%s: a category without a path keeps the current one', async (_, webApi, flag) => {
    const form = mountForm(webApi, flag)

    await chooseCategory('Movies/Drama')
    expect(form.save_path).toBe('/downloads')

    await chooseCategory('Movies')
    expect(form.save_path).toBe('/data/movies')
  })

  test('before qBittorrent 5.0 a subcategory does not follow its parent', async () => {
    const form = mountForm('2.9.2', true)
    await chooseCategory('Movies/Drama')
    expect(form.save_path).toBe('/downloads')
  })

  test('a new name gets the path the server will give it: its name under the default save path', async () => {
    const form = mountForm('2.15.0')
    await chooseCategory('Movies')
    await chooseCategory('Brand new')
    expect(form.save_path).toBe('/downloads/Brand new')
  })

  test('a new subcategory follows its parent, whether the parent exists or not', async () => {
    const form = mountForm('2.15.0')

    await chooseCategory('Movies/Fresh')
    expect(form.save_path).toBe('/data/movies/Fresh')

    await chooseCategory('Abs/New/Deep')
    expect(form.save_path).toBe('/abs/New/Deep')

    await chooseCategory('Fresh/Sub')
    expect(form.save_path).toBe('/downloads/Fresh/Sub')

    await chooseCategory('Fresh/Sub/Deep')
    expect(form.save_path).toBe('/downloads/Fresh/Sub/Deep')
  })

  test('a new subcategory follows its parent on optional mode with the server flag on', async () => {
    const form = mountForm('2.11.4', true)
    await chooseCategory('Fresh/Sub')
    expect(form.save_path).toBe('/downloads/Fresh/Sub')
  })

  test('a new name that is not valid resets to the default save path', async () => {
    const form = mountForm('2.15.0')
    await chooseCategory('Movies')
    await chooseCategory('Fresh//Sub')
    expect(form.save_path).toBe('/downloads')
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
    ['qBittorrent before 5.0', '2.9.2', true],
  ] as const)('%s: a new name resets to the default save path', async (_, webApi, flag) => {
    const form = mountForm(webApi, flag)
    await chooseCategory('Movies')
    await chooseCategory('Fresh/Sub')
    expect(form.save_path).toBe('/downloads')
  })
})

const DEFAULT_SAVE_PATH = '/downloads'
const TV_SAVE_PATH = '/media/tv'
const MUSIC_SAVE_PATH = '/media/music'
const TYPED_SAVE_PATH = '/downloads/special'

describe('Dialogs/AddTorrentParamsForm.vue typed save path', () => {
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
    ])
  })

  function mountTypedForm(initial: AddTorrentParams = {}) {
    const form = reactive<AddTorrentParams>({ save_path: DEFAULT_SAVE_PATH, use_auto_tmm: false, ...initial })
    wrapper = mount(AddTorrentParamsForm, {
      props: { modelValue: form },
      global: { plugins: [pinia, i18n, vuetify] },
    })
    const categoryField = wrapper.findAllComponents(VCombobox).find(c => c.props('autocomplete') === 'categories')!
    const savePathInput = wrapper.findComponent({ ref: 'savePathField' }).find('input:not([type="hidden"])')
    return { form, categoryField, savePathInput }
  }

  test('keeps a typed save path when the category changes with ATM off', async () => {
    const { form, categoryField, savePathInput } = mountTypedForm({ category: 'TV', save_path: TV_SAVE_PATH })
    await savePathInput.setValue(TYPED_SAVE_PATH)
    expect(form.save_path).toBe(TYPED_SAVE_PATH)

    await categoryField.setValue('Music')
    expect(form.category).toBe('Music')
    expect(form.save_path).toBe(TYPED_SAVE_PATH)
  })

  test('keeps a typed save path when the category is cleared with ATM off', async () => {
    const { form, categoryField, savePathInput } = mountTypedForm({ category: 'TV', save_path: TV_SAVE_PATH })
    await savePathInput.setValue(TYPED_SAVE_PATH)

    await categoryField.setValue(null)
    expect(form.category).toBeUndefined()
    expect(form.save_path).toBe(TYPED_SAVE_PATH)
  })

  test('fills in the category save path when nothing was typed', async () => {
    const { form, categoryField } = mountTypedForm()

    await categoryField.setValue('TV')
    expect(form.save_path).toBe(TV_SAVE_PATH)

    await categoryField.setValue('Music')
    expect(form.save_path).toBe(MUSIC_SAVE_PATH)
  })

  test('follows the category save path with ATM on, even after typing', async () => {
    const { form, categoryField, savePathInput } = mountTypedForm()
    await savePathInput.setValue(TYPED_SAVE_PATH)
    form.use_auto_tmm = true

    await categoryField.setValue('Music')
    expect(form.save_path).toBe(MUSIC_SAVE_PATH)
  })

  test('fills in the category save path again after the typed path is cleared', async () => {
    const { form, categoryField, savePathInput } = mountTypedForm()
    await savePathInput.setValue(TYPED_SAVE_PATH)
    await savePathInput.setValue('')

    await categoryField.setValue('Music')
    expect(form.save_path).toBe(MUSIC_SAVE_PATH)
  })
})

describe('Dialogs/AddTorrentParamsForm.vue category name validation', () => {
  const invalid = i18n.global.t('dialogs.category.nameInvalid')

  function errors() {
    return categoryCombobox().props('errorMessages')
  }

  test.each(['Movies', 'Movies/Action', 'Brand new/Sub'])('%j shows no error', async name => {
    mountForm('2.15.0')
    await chooseCategory(name)
    expect(errors()).toEqual([])
  })

  test.each(['Movies/', '/Movies', 'a//b', 'a\\b'])('%j shows an error', async name => {
    mountForm('2.15.0')
    await chooseCategory(name)
    expect(errors()).toEqual([invalid])
  })

  test('no category shows no error', () => {
    mountForm('2.15.0')
    expect(errors()).toEqual([])
  })

  test('text that is typed but not yet chosen is checked too', async () => {
    mountForm('2.15.0')

    categoryCombobox().vm.$emit('update:search', 'Movies/')
    await flushPromises()
    expect(errors()).toEqual([invalid])

    categoryCombobox().vm.$emit('update:search', 'Movies/Action')
    await flushPromises()
    expect(errors()).toEqual([])
  })

  test('the message is shown below the field and goes away with the error', async () => {
    mountForm('2.15.0')
    await chooseCategory('Movies/')
    expect(wrapper!.find('.v-messages').text()).toBe(invalid)

    await chooseCategory('Movies/Action')
    expect(wrapper!.find('.v-messages').text()).toBe('')
  })

  test('the form tells its validity to the dialog, typed text included', async () => {
    mountForm('2.15.0')
    function isValid() {
      return (wrapper!.vm as unknown as { isCategoryValid: boolean }).isCategoryValid
    }
    expect(isValid()).toBe(true)

    categoryCombobox().vm.$emit('update:search', 'Movies/')
    await flushPromises()
    expect(isValid()).toBe(false)

    categoryCombobox().vm.$emit('update:search', 'Movies/Action')
    await flushPromises()
    expect(isValid()).toBe(true)
  })

  test('an invalid name is also reported on a server without subcategories', async () => {
    mountForm('2.8.19')
    await chooseCategory('Movies/')
    expect(errors()).toEqual([invalid])
  })
})
