import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import Filters from './Filters.vue'
import { TorrentState } from '@/constants/qbit'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAppStore, useCategoryStore, useTorrentStore } from '@/stores'

vi.mock('@/services/qbit', () => ({ default: {} }))

const CATEGORIES = ['Movies', 'Movies/Action', 'Movies/Action/Marvel', 'Movies/Drama', 'Movies2', 'Music']

let wrapper: VueWrapper | undefined

function t(key: string, named?: Record<string, unknown>) {
  return i18n.global.t(key, named ?? {})
}

interface MenuOptions {
  include?: string[]
  exclude?: string[]
  webApi?: string
  flag?: boolean
  /** The category of each torrent. */
  torrents?: string[]
  /** The categories that exist. */
  categories?: string[]
}

async function openCategoryMenu(options: MenuOptions = {}) {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  useAppStore().webApiVersion = options.webApi ?? '2.15.0'
  const categoryStore = useCategoryStore()
  categoryStore.serverUseSubcategories = options.flag
  categoryStore.syncFromMaindata(
    true,
    (options.categories ?? CATEGORIES).map(name => [name, { name, savePath: '' }])
  )
  const torrents = useTorrentStore()
  torrents.syncFromMaindata(
    true,
    (options.torrents ?? []).map((category, i) => [`h${i}`, { name: `t${i}`, category, state: TorrentState.UPLOADING, tags: '' }])
  )
  torrents.categoryFilterInclude = options.include ?? []
  torrents.categoryFilterExclude = options.exclude ?? []

  wrapper = mount(Filters, { global: { plugins: [pinia, i18n, vuetify] }, attachTo: document.body })
  const section = wrapper.findAll('.v-list-item').find(item => item.find('.v-list-item-title').text() === t('navbar.side.filters.category.title'))!
  await section.find('.v-field').trigger('mousedown')
  await flushPromises()

  return [...document.body.querySelectorAll('.v-list-item[data-custom-context-menu]')] as HTMLElement[]
}

function rowTitle(row: HTMLElement) {
  return row.querySelector('.v-list-item-title')!.textContent.trim()
}

async function openCategoryTitles(options: MenuOptions = {}) {
  return (await openCategoryMenu(options)).map(rowTitle)
}

async function openCategoryRows(options: MenuOptions = {}) {
  const rows = await openCategoryMenu(options)
  return Object.fromEntries(
    rows.map(row => {
      const icon = row.querySelector('.v-icon')!
      const name = rowTitle(row).replace(/ \([\d/]+\)$/, '')
      const state = row.classList.contains('text-green') ? 'green' : row.classList.contains('text-red') ? 'red' : 'none'
      return [
        name,
        {
          icon: [...icon.classList].find(c => c.startsWith('mdi-') && c !== 'mdi'),
          state,
          dimmed: row.classList.contains('inherited-state'),
          label: icon.getAttribute('title'),
        },
      ]
    })
  )
}

function included(source: string) {
  return t('navbar.side.filters.inherited.include', { name: source })
}

function excluded(source: string) {
  return t('navbar.side.filters.inherited.exclude', { name: source })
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
  vi.stubGlobal('visualViewport', { addEventListener: () => {}, removeEventListener: () => {}, width: 1024, height: 768 })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('Filters.vue category filter inherited states', () => {
  test('subcategories of an included category are marked as implicitly included', async () => {
    const rows = await openCategoryRows({ include: ['Movies'] })

    expect(rows['Movies']).toEqual({ icon: 'mdi-plus-box', state: 'green', dimmed: false, label: null })
    expect(rows['Movies/Action']).toEqual({ icon: 'mdi-plus-box-outline', state: 'green', dimmed: true, label: included('Movies') })
    expect(rows['Movies/Action/Marvel']).toEqual({ icon: 'mdi-plus-box-outline', state: 'green', dimmed: true, label: included('Movies') })
    expect(rows['Movies/Drama']).toMatchObject({ icon: 'mdi-plus-box-outline', dimmed: true })
  })

  test('unrelated and similarly named categories are not marked', async () => {
    const rows = await openCategoryRows({ include: ['Movies'] })

    for (const name of ['Movies2', 'Music', t('navbar.side.filters.category.empty')]) {
      expect(rows[name]).toEqual({ icon: 'mdi-checkbox-blank-outline', state: 'none', dimmed: false, label: null })
    }
  })

  test('subcategories of an excluded category are marked as implicitly excluded', async () => {
    const rows = await openCategoryRows({ exclude: ['Movies'] })

    expect(rows['Movies']).toEqual({ icon: 'mdi-minus-box', state: 'red', dimmed: false, label: null })
    expect(rows['Movies/Action']).toEqual({ icon: 'mdi-minus-box-outline', state: 'red', dimmed: true, label: excluded('Movies') })
    expect(rows['Movies/Action/Marvel']).toEqual({ icon: 'mdi-minus-box-outline', state: 'red', dimmed: true, label: excluded('Movies') })
    expect(rows['Music']).toMatchObject({ state: 'none', dimmed: false })
  })

  test('a subcategory with its own state overrides its parent, and passes it on to its own subcategories', async () => {
    const rows = await openCategoryRows({ include: ['Movies'], exclude: ['Movies/Action'] })

    expect(rows['Movies']).toMatchObject({ icon: 'mdi-plus-box', dimmed: false })
    expect(rows['Movies/Action']).toEqual({ icon: 'mdi-minus-box', state: 'red', dimmed: false, label: null })
    expect(rows['Movies/Action/Marvel']).toEqual({ icon: 'mdi-minus-box-outline', state: 'red', dimmed: true, label: excluded('Movies/Action') })
    expect(rows['Movies/Drama']).toEqual({ icon: 'mdi-plus-box-outline', state: 'green', dimmed: true, label: included('Movies') })
  })

  test('an included subcategory of an excluded category stands out from the rest', async () => {
    const rows = await openCategoryRows({ include: ['Movies/Action'], exclude: ['Movies'] })

    expect(rows['Movies/Action']).toMatchObject({ icon: 'mdi-plus-box', dimmed: false })
    expect(rows['Movies/Action/Marvel']).toEqual({ icon: 'mdi-plus-box-outline', state: 'green', dimmed: true, label: included('Movies/Action') })
    expect(rows['Movies/Drama']).toEqual({ icon: 'mdi-minus-box-outline', state: 'red', dimmed: true, label: excluded('Movies') })
  })

  test('nothing is marked without a filter', async () => {
    const rows = await openCategoryRows()
    expect(Object.values(rows).every(row => row.state === 'none' && !row.dimmed)).toBe(true)
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
  ] as const)('%s: nothing is implied by a parent', async (_, webApi, flag) => {
    const rows = await openCategoryRows({ include: ['Movies'], exclude: ['Music'], webApi, flag })

    expect(rows['Movies']).toMatchObject({ icon: 'mdi-plus-box' })
    expect(rows['Movies/Action']).toEqual({ icon: 'mdi-checkbox-blank-outline', state: 'none', dimmed: false, label: null })
  })

  test('optional mode with the server flag on marks subcategories', async () => {
    const rows = await openCategoryRows({ include: ['Movies'], webApi: '2.11.4', flag: true })
    expect(rows['Movies/Action']).toMatchObject({ icon: 'mdi-plus-box-outline', dimmed: true })
  })
})

function openTooltips() {
  return [...document.body.querySelectorAll('.v-tooltip.v-overlay--active .v-overlay__content')].map(tooltip => tooltip.textContent.trim())
}

describe('Filters.vue category filter counts', () => {
  // Movies: 1 direct, Movies/Action: 2 direct, Movies/Action/Marvel: 1 direct, Music: 1 direct, uncategorized: 1.
  const torrents = ['Movies', 'Movies/Action', 'Movies/Action', 'Movies/Action/Marvel', 'Music', '']

  test('categories with subcategories show their own and total count', async () => {
    const titles = await openCategoryTitles({ torrents })

    expect(titles).toEqual([
      `${t('navbar.side.filters.category.empty')} (1)`,
      'Movies (1/4)',
      'Movies/Action (2/3)',
      'Movies/Action/Marvel (1)',
      'Movies/Drama (0)',
      'Movies2 (0)',
      'Music (1)',
    ])
  })

  test('a category with subcategories but no torrents shows zeros', async () => {
    const titles = await openCategoryTitles({ torrents: ['Music'] })
    expect(titles).toContain('Movies (0/0)')
    expect(titles).toContain('Movies/Action (0/0)')
  })

  test.each([
    ['unsupported server', '2.8.19', undefined],
    ['optional mode with the server flag off', '2.11.4', false],
  ] as const)('%s: only the number of torrents in the category itself', async (_, webApi, flag) => {
    const titles = await openCategoryTitles({ torrents, webApi, flag })

    expect(titles).toEqual([
      `${t('navbar.side.filters.category.empty')} (1)`,
      'Movies (1)',
      'Movies/Action (2)',
      'Movies/Action/Marvel (1)',
      'Movies/Drama (0)',
      'Movies2 (0)',
      'Music (1)',
    ])
  })

  test('optional mode with the server flag on shows both counts', async () => {
    const titles = await openCategoryTitles({ torrents, webApi: '2.11.4', flag: true })
    expect(titles).toContain('Movies (1/4)')
  })

  describe('order', () => {
    // A plain sort on the full name puts "Movies 2" and "Movies-old" between "Movies" and "Movies/Action".
    const names = ['Movies/Action', 'Movies-old', 'Movies', 'Movies 2', 'Movies/Action/Marvel', 'Movies2', 'Movies/Drama']

    async function openCategoryNames(options: MenuOptions) {
      return (await openCategoryTitles({ categories: names, ...options })).map(title => title.replace(/ \([\d/]+\)$/, ''))
    }

    test('uncategorized comes first and subcategories follow their parent directly', async () => {
      expect(await openCategoryNames({})).toEqual([
        t('navbar.side.filters.category.empty'),
        'Movies',
        'Movies/Action',
        'Movies/Action/Marvel',
        'Movies/Drama',
        'Movies 2',
        'Movies-old',
        'Movies2',
      ])
    })

    test('optional mode with the server flag on groups them too', async () => {
      const order = await openCategoryNames({ webApi: '2.11.4', flag: true })
      expect(order.slice(1, 5)).toEqual(['Movies', 'Movies/Action', 'Movies/Action/Marvel', 'Movies/Drama'])
    })

    test.each([
      ['unsupported server', '2.8.19', undefined],
      ['optional mode with the server flag off', '2.11.4', false],
    ] as const)('%s: a plain sort on the full name, as nothing is grouped there', async (_, webApi, flag) => {
      const order = await openCategoryNames({ webApi, flag })
      expect(order.slice(1)).toEqual([...names].sort((a, b) => a.localeCompare(b)))
    })
  })

  test('hovering a category with subcategories explains the two numbers', async () => {
    const [, movies] = await openCategoryMenu({ torrents })

    movies.querySelector('.v-list-item-title')!.dispatchEvent(new MouseEvent('mouseenter'))
    await flushPromises()

    expect(openTooltips()).toEqual([t('navbar.side.filters.category.countTooltip', { own: 1, total: 4 })])
  })

  test('categories without subcategories have no tooltip', async () => {
    const rows = await openCategoryMenu({ torrents })
    const music = rows[rows.length - 1]

    music.querySelector('.v-list-item-title')!.dispatchEvent(new MouseEvent('mouseenter'))
    await flushPromises()

    expect(openTooltips()).toEqual([])
  })
})
