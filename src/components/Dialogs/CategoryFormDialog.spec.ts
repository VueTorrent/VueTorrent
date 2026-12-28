import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import CategoryFormDialog from './CategoryFormDialog.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAppStore, useCategoryStore } from '@/stores'
import { Category } from '@/types/qbit/models'

const mocks = vi.hoisted(() => ({ createCategory: vi.fn(), editCategory: vi.fn() }))

vi.mock('@/services/qbit', () => ({ default: mocks }))

let wrapper: VueWrapper | undefined

async function mountDialog(props: { initialName?: string; initialCategory?: Category } = {}, webApiVersion = '2.15.0', categories: string[] = []) {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  useAppStore().webApiVersion = webApiVersion
  useCategoryStore().serverUseSubcategories = undefined
  useCategoryStore().syncFromMaindata(
    true,
    categories.map(name => [name, {}])
  )

  wrapper = mount(CategoryFormDialog, {
    props: { guid: 'category-dialog', ...props },
    global: { plugins: [pinia, i18n, vuetify] },
    attachTo: document.body,
  })
  await flushPromises()
}

function nameField() {
  const label = i18n.global.t('dialogs.category.name')
  return wrapper!.findAllComponents({ name: 'VTextField' }).find(field => field.props('label') === label)!
}

async function typeName(name: string) {
  nameField().vm.$emit('update:modelValue', name)
  await flushPromises()
}

function saveButton() {
  return [...document.body.querySelectorAll('button')].find(button => button.textContent?.trim() === i18n.global.t('common.save'))!
}

function errorText() {
  return nameField().element.querySelector('.v-messages')?.textContent?.trim() ?? ''
}

beforeEach(() => {
  vi.clearAllMocks()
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

describe('Dialogs/CategoryFormDialog.vue name validation', () => {
  test.each(['Movies', 'Movies/Action', 'a/b/c', 'A B', 'Movies 2/Action'])('%j can be saved', async name => {
    await mountDialog()
    await typeName(name)

    expect(saveButton().disabled).toBe(false)
    expect(errorText()).toBe('')
  })

  test.each(['/', 'Movies/', '/Movies', 'a//b', 'a\\b'])('%j cannot be saved and says why', async name => {
    await mountDialog()
    await typeName(name)

    expect(saveButton().disabled).toBe(true)
    expect(errorText()).toBe(i18n.global.t('dialogs.category.nameInvalid'))
  })

  test('an empty name is reported as required, not as invalid', async () => {
    await mountDialog()
    await typeName('x')
    await typeName('')

    expect(saveButton().disabled).toBe(true)
    expect(errorText()).toBe(i18n.global.t('dialogs.category.nameRequired'))
  })

  test('an existing name cannot be created', async () => {
    await mountDialog({}, '2.15.0', ['Movies'])
    await typeName('Movies')

    expect(saveButton().disabled).toBe(true)
    expect(errorText()).toBe(i18n.global.t('dialogs.category.nameExists'))
  })

  test.each(['movies', 'Movies ', 'Movies/Action'])('%j does not collide with Movies', async name => {
    await mountDialog({}, '2.15.0', ['Movies'])
    await typeName(name)

    expect(saveButton().disabled).toBe(false)
  })

  test('editing keeps its own name but cannot take another one', async () => {
    const initialCategory = { name: 'Movies', savePath: '', downloadPathEnabled: false, downloadPath: '' }
    await mountDialog({ initialCategory }, '2.8.19', ['Movies', 'Series'])

    await typeName('Movies')
    expect(saveButton().disabled).toBe(false)

    await typeName('Series')
    expect(saveButton().disabled).toBe(true)
    expect(errorText()).toBe(i18n.global.t('dialogs.category.nameExists'))
  })

  test('the same rule applies on a server without subcategories', async () => {
    await mountDialog({}, '2.8.19')

    await typeName('Movies/')
    expect(saveButton().disabled).toBe(true)

    await typeName('Movies/Action')
    expect(saveButton().disabled).toBe(false)
  })

  test('a subcategory name that is only the parent cannot be saved until a name follows it', async () => {
    await mountDialog({ initialName: 'Movies/' })
    expect(nameField().props('modelValue')).toBe('Movies/')
    expect(saveButton().disabled).toBe(true)

    await typeName('Movies/Action')
    expect(saveButton().disabled).toBe(false)
  })

  test('saving a valid name creates the category with it', async () => {
    await mountDialog({ initialName: 'Movies/' })
    await typeName('Movies/Action')

    saveButton().click()
    await flushPromises()

    expect(mocks.createCategory).toHaveBeenCalledTimes(1)
    expect(mocks.createCategory.mock.calls[0][0]).toMatchObject({ name: 'Movies/Action' })
  })

  test('an invalid name is never sent', async () => {
    await mountDialog()
    await typeName('Movies/')

    saveButton().click()
    nameField().element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await flushPromises()

    expect(mocks.createCategory).not.toHaveBeenCalled()
  })
})
