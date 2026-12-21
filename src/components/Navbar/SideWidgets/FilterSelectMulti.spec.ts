import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import FilterSelectMulti from './FilterSelectMulti.vue'
import { FilterState, FilterType } from '@/constants/vuetorrent'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'

describe('FilterSelectMulti', () => {
  test('exposes filter mode as a keyboard-operable toggle', async () => {
    const wrapper = mount(FilterSelectMulti, {
      props: {
        title: 'Category Filter',
        items: [],
        filterType: FilterType.CONJUNCTIVE,
        include: [],
        exclude: [],
      },
      global: {
        plugins: [createTestingPinia(), i18n, vuetify],
      },
    })

    const button = wrapper.find('button.filter-type-button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-label')).toContain('Category Filter')
    expect(button.attributes('aria-pressed')).toBe('true')

    await button.trigger('click')
    expect(wrapper.emitted('toggleFilterType')).toHaveLength(1)

    const bubbledKeydown = vi.fn()
    wrapper.element.addEventListener('keydown', bubbledKeydown)
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    button.element.dispatchEvent(enter)
    expect(bubbledKeydown).not.toHaveBeenCalled()
    expect(enter.defaultPrevented).toBe(false)

    await wrapper.setProps({ filterType: FilterType.DISJUNCTIVE })
    expect(button.attributes('aria-pressed')).toBe('false')
  })

  test('has no filter mode toggle without a filter type', () => {
    const wrapper = mount(FilterSelectMulti, {
      props: { title: 'Category Filter', items: [], include: [], exclude: [] },
      global: { plugins: [createTestingPinia(), i18n, vuetify] },
    })

    expect(wrapper.find('button.filter-type-button').exists()).toBe(false)
  })
})

describe('FilterSelectMulti inherited states', () => {
  type Inherited = { state: FilterState.INCLUDED | FilterState.EXCLUDED; source: string }

  let wrapper: VueWrapper | undefined

  beforeEach(() => {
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

  async function openItems(items: { title: string; value: string; inherited?: Inherited }[], include: string[] = [], exclude: string[] = []) {
    wrapper = mount(FilterSelectMulti, {
      props: { title: 'Category Filter', items, include, exclude },
      global: { plugins: [createTestingPinia(), i18n, vuetify] },
      attachTo: document.body,
    })
    await wrapper.find('.v-field').trigger('mousedown')
    await flushPromises()
    return [...document.body.querySelectorAll('.v-list-item[data-custom-context-menu]')] as HTMLElement[]
  }

  function describeRow(row: HTMLElement) {
    const icon = row.querySelector('.v-icon')!
    return {
      icon: [...icon.classList].find(c => c.startsWith('mdi-') && c !== 'mdi'),
      green: row.classList.contains('text-green'),
      red: row.classList.contains('text-red'),
      dimmed: row.classList.contains('inherited-state'),
      label: icon.getAttribute('aria-label'),
      title: icon.getAttribute('title'),
    }
  }

  test('a value without any state looks unchanged', async () => {
    const [row] = await openItems([{ title: 'Movies/Action (3)', value: 'Movies/Action' }])

    expect(describeRow(row)).toEqual({ icon: 'mdi-checkbox-blank-outline', green: false, red: false, dimmed: false, label: null, title: null })
  })

  test('a value included through a parent is shown as implicitly included', async () => {
    const [row] = await openItems([{ title: 'Movies/Action (3)', value: 'Movies/Action', inherited: { state: FilterState.INCLUDED, source: 'Movies' } }])

    expect(describeRow(row)).toEqual({
      icon: 'mdi-plus-box-outline',
      green: true,
      red: false,
      dimmed: true,
      label: i18n.global.t('navbar.side.filters.inherited.include', { name: 'Movies' }),
      title: i18n.global.t('navbar.side.filters.inherited.include', { name: 'Movies' }),
    })
  })

  test('a value excluded through a parent is shown as implicitly excluded', async () => {
    const [row] = await openItems([{ title: 'Movies/Action (3)', value: 'Movies/Action', inherited: { state: FilterState.EXCLUDED, source: 'Movies' } }])

    expect(describeRow(row)).toEqual({
      icon: 'mdi-minus-box-outline',
      green: false,
      red: true,
      dimmed: true,
      label: i18n.global.t('navbar.side.filters.inherited.exclude', { name: 'Movies' }),
      title: i18n.global.t('navbar.side.filters.inherited.exclude', { name: 'Movies' }),
    })
  })

  test.each([
    ['included', ['Movies/Action'], [], 'mdi-plus-box', true],
    ['excluded', [], ['Movies/Action'], 'mdi-minus-box', false],
  ])('a value that is %s itself ignores what its parent implies', async (_, include, exclude, icon, green) => {
    const opposite = green ? FilterState.EXCLUDED : FilterState.INCLUDED
    const [row] = await openItems([{ title: 'Movies/Action (3)', value: 'Movies/Action', inherited: { state: opposite, source: 'Movies' } }], include, exclude)

    expect(describeRow(row)).toEqual({ icon, green, red: !green, dimmed: false, label: null, title: null })
  })

  test('clicking an implicitly included value still cycles its own state', async () => {
    const include: string[] = []
    const exclude: string[] = []
    const [row] = await openItems([{ title: 'Movies/Action (3)', value: 'Movies/Action', inherited: { state: FilterState.INCLUDED, source: 'Movies' } }], include, exclude)

    row.click()
    expect(include).toEqual(['Movies/Action'])
    expect(exclude).toEqual([])

    row.click()
    expect(include).toEqual([])
    expect(exclude).toEqual(['Movies/Action'])

    row.click()
    expect(include).toEqual([])
    expect(exclude).toEqual([])
  })

  test.each([
    ['included', ['Movies'], [], [], []],
    ['excluded', [], ['Movies'], [], []],
    ['the last of several', ['Movies', 'Music'], ['Books'], ['Movies', 'Music'], []],
  ])('removing the selection with Backspace disables %s value', async (_, include, exclude, expectedInclude, expectedExclude) => {
    wrapper = mount(FilterSelectMulti, {
      props: { title: 'Category Filter', items: ['Movies', 'Music', 'Books'].map(value => ({ title: value, value })), include, exclude },
      global: { plugins: [createTestingPinia(), i18n, vuetify] },
      attachTo: document.body,
    })

    const input = wrapper.find('input')
    await input.trigger('focus')
    await input.trigger('keydown', { key: 'Backspace' })
    await input.trigger('keydown', { key: 'Backspace' })
    await flushPromises()

    expect(include).toEqual(expectedInclude)
    expect(exclude).toEqual(expectedExclude)
  })
})
