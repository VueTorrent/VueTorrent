import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import TagsAndCategories from './TagsAndCategories.vue'
import { TorrentState } from '@/constants/qbit'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAppStore, useCategoryStore, useDialogStore, useMaindataStore, useTagStore, useTorrentStore } from '@/stores'

vi.mock('@/services/qbit', () => ({ default: {} }))
vi.mock('@/stores/dashboard', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useDashboardStore: defineStore('dashboard', () => ({ selectedTorrents: ref<string[]>([]) })) }
})
vi.mock('@/stores/navbar', async () => {
  const { defineStore } = await import('pinia')
  return { useNavbarStore: defineStore('navbar', () => ({ pushTimeData: vi.fn(), pushDownloadData: vi.fn(), pushUploadData: vi.fn() })) }
})
vi.mock('@/stores/vuetorrent', async () => {
  const { defineStore } = await import('pinia')
  const { ref } = await import('vue')
  return { useVueTorrentStore: defineStore('vuetorrent', () => ({ refreshInterval: ref(2000), redirectToLogin: vi.fn() })) }
})

const VirtualScrollStub = defineComponent({
  name: 'VVirtualScroll',
  props: { items: { type: Array, default: () => [] } },
  setup(props, { slots, expose }) {
    expose({ scrollToIndex: vi.fn() })
    return () =>
      h(
        'div',
        props.items.map((item, index) => slots.default?.({ item, index }))
      )
  },
})

function t(key: string) {
  return i18n.global.t(key)
}

let wrapper: VueWrapper | undefined

function seedCategories(...names: string[]) {
  useCategoryStore().syncFromMaindata(
    true,
    names.map(name => [name, { name }])
  )
}

/** Replaces the refresh of the categories, which asks the server. */
function stubRefresh(onRefresh: () => void = () => {}) {
  return vi.spyOn(useMaindataStore(), 'syncMaindata').mockImplementation(() => {
    onRefresh()
    return Promise.resolve() as never
  })
}

function seedTorrents(...categories: string[]) {
  useTorrentStore().syncFromMaindata(
    true,
    categories.map((category, i) => [`hash${i}`, { name: `t${i}`, category, state: TorrentState.UPLOADING, tags: '' }])
  )
}

async function hover(element: ReturnType<VueWrapper['find']>) {
  // Vuetify attaches the listeners of a tooltip that sits inside its activator after the mount.
  await flushPromises()
  await element.trigger('mouseenter')
  await flushPromises()
}

/** The lines of each tooltip that is open. */
function openTooltips() {
  return [...document.body.querySelectorAll('.v-tooltip.v-overlay--active .v-overlay__content')].map(tooltip =>
    [...tooltip.childNodes]
      .filter(node => node.nodeType !== Node.COMMENT_NODE)
      .map(node => node.textContent?.trim() ?? '')
      .filter(line => line !== '')
  )
}

function stubCreateDialog() {
  return vi.spyOn(useDialogStore(), 'createDialog').mockReturnValue('guid')
}

function mountSettings() {
  wrapper = mount(TagsAndCategories, { global: { plugins: [i18n, vuetify], stubs: { VVirtualScroll: VirtualScrollStub } } })
  return wrapper
}

function rowTexts(w: VueWrapper) {
  return w.findAll('.vt-tree-row').map(row => row.text().replace(/\s+/g, ' ').trim())
}

function row(w: VueWrapper, index: number) {
  return w.findAll('.vt-tree-row')[index]
}

describe('TagsAndCategories.vue categories', () => {
  beforeEach(() => {
    setActivePinia(createTestingPinia({ stubActions: false }))
    useAppStore().webApiVersion = '2.15.0'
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
  })

  it('explains the create subcategory button when hovering it', async () => {
    seedCategories('A', 'D')
    const w = mountSettings()

    await hover(row(w, 0).find(`[aria-label="${t('settings.tagsAndCategories.createSubcategory')}"]`))

    expect(openTooltips()).toEqual([[t('settings.tagsAndCategories.createSubcategory')]])
  })

  it('shows the full name and explains the two counts when hovering a category with subcategories', async () => {
    seedCategories('A', 'A/B', 'A/B/C', 'D')
    seedTorrents('A', 'A/B', 'A/B', 'A/B/C', 'A/B/C', 'A/B/C', 'D')
    const w = mountSettings()

    await hover(row(w, 1).find('.text-truncate'))

    expect(openTooltips()).toEqual([['A/B', i18n.global.t('navbar.side.filters.category.countTooltip', { own: 2, total: 5 })]])
  })

  it('shows only the full name when hovering a category without subcategories', async () => {
    seedCategories('A', 'A/B', 'A/B/C', 'D')
    const w = mountSettings()

    await hover(row(w, 2).find('.text-truncate'))

    expect(openTooltips()).toEqual([['A/B/C']])
  })

  it('shows only the name when hovering a category on a server without subcategories', async () => {
    useAppStore().webApiVersion = '2.8.19'
    seedCategories('A', 'A/B')
    const w = mountSettings()

    await hover(row(w, 1).find('.text-truncate'))

    expect(openTooltips()).toEqual([['A/B']])
  })

  it('shows subcategories nested under their parent, expanded by default', () => {
    seedCategories('A', 'A/B', 'A/B/C', 'D')
    const w = mountSettings()

    expect(rowTexts(w)).toEqual(['A (0/0)', 'B (0/0)', 'C (0)', 'D (0)'])
    const paddings = w.findAll('.vt-tree-row').map(el => (el.element as HTMLElement).style.paddingLeft)
    expect(paddings[0]).toBe('0px')
    expect(paddings[1]).not.toBe('0px')
    expect(paddings[2]).not.toBe(paddings[1])
  })

  it('hides the descendants of a collapsed parent', async () => {
    seedCategories('A', 'A/B', 'A/B/C', 'D')
    const w = mountSettings()

    await row(w, 0).find('.vt-tree-toggle').trigger('click')

    expect(rowTexts(w)).toEqual(['A (0/0)', 'D (0)'])
  })

  it('shows the own and the total number of torrents of a category with subcategories', () => {
    seedCategories('A', 'A/B', 'A/B/C', 'D')
    seedTorrents('A', 'A/B', 'A/B', 'A/B/C', 'A/B/C', 'A/B/C', 'D')
    const w = mountSettings()

    expect(rowTexts(w)).toEqual(['A (1/6)', 'B (2/5)', 'C (3)', 'D (1)'])
  })

  it('shows only the number of torrents of a category when subcategories are not supported', () => {
    useAppStore().webApiVersion = '2.8.19'
    seedCategories('A', 'A/B')
    seedTorrents('A', 'A/B', 'A/B')
    const w = mountSettings()

    expect(rowTexts(w)).toEqual(['A (1)', 'A/B (2)'])
  })

  it('expands a parent when its first subcategory appears, and keeps a collapsed parent collapsed', async () => {
    seedCategories('A', 'D', 'E', 'E/F')
    const w = mountSettings()
    expect(rowTexts(w)).toEqual(['A (0)', 'D (0)', 'E (0/0)', 'F (0)'])

    await row(w, 2).find('.vt-tree-toggle').trigger('click')
    expect(rowTexts(w)).toEqual(['A (0)', 'D (0)', 'E (0/0)'])

    useCategoryStore().syncFromMaindata(false, [
      ['A/B', { name: 'A/B' }],
      ['E/G', { name: 'E/G' }],
    ])
    await nextTick()

    expect(rowTexts(w)).toEqual(['A (0/0)', 'B (0)', 'D (0)', 'E (0/0)'])
  })

  it('does not nest anything when subcategories are not supported', () => {
    useAppStore().webApiVersion = '2.8.19'
    seedCategories('A', 'A/B')
    const w = mountSettings()

    expect(rowTexts(w)).toEqual(['A (0)', 'A/B (0)'])
    expect(w.find(`[aria-label="${t('settings.tagsAndCategories.createSubcategory')}"]`).exists()).toBe(false)
  })

  it('opens the form with the parent name as prefix to create a subcategory', async () => {
    seedCategories('A', 'D')
    const createDialog = stubCreateDialog()
    const w = mountSettings()

    await row(w, 0)
      .find(`[aria-label="${t('settings.tagsAndCategories.createSubcategory')}"]`)
      .trigger('click')

    expect(createDialog).toHaveBeenCalledWith(expect.anything(), { initialCategory: undefined, namePrefix: 'A/' }, expect.any(Function))
  })

  it('opens the form with the category to edit it', async () => {
    seedCategories('A', 'D')
    const createDialog = stubCreateDialog()
    const w = mountSettings()

    await row(w, 1)
      .find(`[aria-label="${t('common.edit')}"]`)
      .trigger('click')

    expect(createDialog).toHaveBeenCalledWith(expect.anything(), { initialCategory: expect.objectContaining({ name: 'D' }), namePrefix: undefined }, expect.any(Function))
  })

  it('asks for a plain confirmation to delete a category without subcategories', async () => {
    seedCategories('A', 'A/B', 'D')
    const confirmAction = vi.spyOn(useDialogStore(), 'confirmAction').mockImplementation(() => {})
    const confirmListAction = vi.spyOn(useDialogStore(), 'confirmListAction').mockImplementation(() => {})
    stubRefresh()
    const w = mountSettings()

    await row(w, 2)
      .find(`[aria-label="${t('common.delete')}"]`)
      .trigger('click')
    await flushPromises()

    expect(confirmAction).toHaveBeenCalledWith(expect.objectContaining({ title: t('dialogs.confirm.deleteCategory'), text: 'D' }))
    expect(confirmListAction).not.toHaveBeenCalled()
  })

  it('lists the subcategories that go away with a deleted parent', async () => {
    seedCategories('A', 'A/B', 'A/B/C', 'D')
    const confirmAction = vi.spyOn(useDialogStore(), 'confirmAction').mockImplementation(() => {})
    const confirmListAction = vi.spyOn(useDialogStore(), 'confirmListAction').mockImplementation(() => {})
    stubRefresh()
    const w = mountSettings()

    await row(w, 0)
      .find(`[aria-label="${t('common.delete')}"]`)
      .trigger('click')
    await flushPromises()

    expect(confirmAction).not.toHaveBeenCalled()
    expect(confirmListAction).toHaveBeenCalledWith(expect.objectContaining({ title: t('dialogs.confirm.deleteCategoryWithSubcategories'), items: ['A', 'A/B', 'A/B/C'] }))
  })

  it('refreshes the categories before listing the subcategories that go away', async () => {
    seedCategories('A', 'A/B', 'D')
    const confirmListAction = vi.spyOn(useDialogStore(), 'confirmListAction').mockImplementation(() => {})
    stubRefresh(() => seedCategories('A', 'A/B', 'A/NEW', 'D'))
    const w = mountSettings()

    await row(w, 0)
      .find(`[aria-label="${t('common.delete')}"]`)
      .trigger('click')
    await flushPromises()

    expect(confirmListAction).toHaveBeenCalledWith(expect.objectContaining({ items: ['A', 'A/B', 'A/NEW'] }))
  })

  it('still asks for a confirmation when the refresh fails', async () => {
    seedCategories('A', 'A/B', 'D')
    const confirmListAction = vi.spyOn(useDialogStore(), 'confirmListAction').mockImplementation(() => {})
    vi.spyOn(useMaindataStore(), 'syncMaindata').mockImplementation(() => {
      throw new Error('offline')
    })
    const w = mountSettings()

    await row(w, 0)
      .find(`[aria-label="${t('common.delete')}"]`)
      .trigger('click')
    await flushPromises()

    expect(confirmListAction).toHaveBeenCalledWith(expect.objectContaining({ items: ['A', 'A/B'] }))
  })

  it('removes only the chosen category after the confirmation', async () => {
    seedCategories('A', 'A/B', 'D')
    const confirmListAction = vi.spyOn(useDialogStore(), 'confirmListAction').mockImplementation(() => {})
    vi.spyOn(useMaindataStore(), 'startMaindataSync').mockImplementation(() => {})
    const deleteCategories = vi.spyOn(useCategoryStore(), 'deleteCategories').mockResolvedValue(undefined)
    stubRefresh()
    const w = mountSettings()

    await row(w, 0)
      .find(`[aria-label="${t('common.delete')}"]`)
      .trigger('click')
    await flushPromises()
    await confirmListAction.mock.calls[0][0].onConfirm!()

    expect(deleteCategories).toHaveBeenCalledWith(['A'])
  })

  it('highlights the clicked row without selecting it through its buttons', async () => {
    seedCategories('A', 'D')
    stubCreateDialog()
    const w = mountSettings()

    await row(w, 0)
      .find(`[aria-label="${t('common.edit')}"]`)
      .trigger('click')
    expect(w.findAll('.vt-tree-row.selected')).toHaveLength(0)

    await row(w, 1).trigger('click')
    expect(w.findAll('.vt-tree-row').map(el => el.classes('selected'))).toEqual([false, true])
  })

  it('moves the highlight with the arrow keys', async () => {
    seedCategories('A', 'D')
    const w = mountSettings()

    await row(w, 0).trigger('click')
    await w.find('.vt-tree-view').trigger('keydown', { key: 'ArrowDown' })

    expect(w.findAll('.vt-tree-row').map(el => el.classes('selected'))).toEqual([false, true])
  })

  it('shows the empty state instead of the tree and disables deleting unused categories', () => {
    const w = mountSettings()

    expect(w.text()).toContain(t('settings.tagsAndCategories.noCategories'))
    expect(w.find('.vt-tree-view').exists()).toBe(false)
    const deleteUnused = w.findAll('button').find(button => button.text() === t('settings.tagsAndCategories.deleteUnusedCategories'))!
    expect(deleteUnused.attributes('disabled')).toBeDefined()
  })

  it('enables deleting unused categories when there are some', () => {
    seedCategories('A')
    const w = mountSettings()

    const deleteUnused = w.findAll('button').find(button => button.text() === t('settings.tagsAndCategories.deleteUnusedCategories'))!
    expect(deleteUnused.attributes('disabled')).toBeUndefined()
  })

  it('draws a divider under every category row except the last', async () => {
    seedCategories('A', 'A/B', 'C')
    const w = mountSettings()
    expect(w.findAll('.vt-tree-row').map(el => el.classes('divided'))).toEqual([true, true, false])

    await w.find('.vt-tree-toggle').trigger('click')
    expect(w.findAll('.vt-tree-row').map(el => el.classes('divided'))).toEqual([true, false])
  })
})

describe('TagsAndCategories.vue tags', () => {
  beforeEach(() => {
    setActivePinia(createTestingPinia({ stubActions: false }))
    useAppStore().webApiVersion = '2.15.0'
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

  function tagColumn(w: VueWrapper) {
    return w.findAll('.v-col')[0]
  }

  it('draws a divider under every tag except the last', () => {
    useTagStore().syncFromMaindata(true, ['a', 'b', 'c'])
    const w = mountSettings()

    expect(
      tagColumn(w)
        .findAll('.divided')
        .map(row => row.text())
    ).toEqual(['a (0)', 'b (0)'])
  })

  it('lists the tags in a flat list', () => {
    useTagStore().syncFromMaindata(true, ['a', 'b', 'c'])
    const w = mountSettings()

    expect(
      tagColumn(w)
        .findAll('[title]')
        .map(name => name.text())
    ).toEqual(['a (0)', 'b (0)', 'c (0)'])
    expect(tagColumn(w).find('.v-sheet').exists()).toBe(false)
  })

  it('opens the form with the tag to edit it', async () => {
    useTagStore().syncFromMaindata(true, ['a', 'b'])
    const createDialog = stubCreateDialog()
    const w = mountSettings()

    await tagColumn(w)
      .findAll(`[aria-label="${t('common.edit')}"]`)[1]
      .trigger('click')

    expect(createDialog).toHaveBeenCalledWith(expect.anything(), { initialTag: 'b' }, expect.any(Function))
  })

  it('asks for a confirmation to delete a tag', async () => {
    useTagStore().syncFromMaindata(true, ['a', 'b'])
    const confirmAction = vi.spyOn(useDialogStore(), 'confirmAction').mockImplementation(() => {})
    const w = mountSettings()

    await tagColumn(w)
      .findAll(`[aria-label="${t('common.delete')}"]`)[0]
      .trigger('click')

    expect(confirmAction).toHaveBeenCalledWith(expect.objectContaining({ title: t('dialogs.confirm.deleteTag'), text: 'a' }))
  })

  it('shows the empty state when there are no tags', () => {
    const w = mountSettings()
    expect(tagColumn(w).text()).toContain(t('settings.tagsAndCategories.noTags'))
  })
})
