import { describe, expect, test } from 'vitest'
import { createCategoryMatcher, migrateLegacyCategoryFilter, migrateLegacyFilterPresets, resolveCategoryRule } from './categoryFilter'

const CATEGORIES = ['', 'Movies', 'Movies/Action', 'Movies/Action/Test', 'Movies/Drama', 'Movies2', 'Music', 'Music/Rock']

function matched(include: string[], exclude: string[], nested = true) {
  const matches = createCategoryMatcher(include, exclude, nested)
  return CATEGORIES.filter(matches)
}

function rules(include: string[], exclude: string[]) {
  return { include: new Set(include), exclude: new Set(exclude) }
}

describe('helpers/categoryFilter resolveCategoryRule', () => {
  test('the category itself carries its own state', () => {
    expect(resolveCategoryRule('Movies', rules(['Movies'], []), true)).toEqual({ rule: 'include', source: 'Movies' })
    expect(resolveCategoryRule('Movies', rules([], ['Movies']), true)).toEqual({ rule: 'exclude', source: 'Movies' })
  })

  test('descendants inherit the state of an ancestor', () => {
    expect(resolveCategoryRule('Movies/Action/Test', rules(['Movies'], []), true)).toEqual({ rule: 'include', source: 'Movies' })
    expect(resolveCategoryRule('Movies/Action/Test', rules([], ['Movies/Action']), true)).toEqual({ rule: 'exclude', source: 'Movies/Action' })
  })

  test('the nearest explicit state wins', () => {
    expect(resolveCategoryRule('Movies/Action/Test', rules(['Movies'], ['Movies/Action']), true)).toEqual({ rule: 'exclude', source: 'Movies/Action' })
    expect(resolveCategoryRule('Movies/Action/Test', rules(['Movies/Action/Test'], ['Movies']), true)).toEqual({ rule: 'include', source: 'Movies/Action/Test' })
    expect(resolveCategoryRule('Movies/Action', rules(['Movies/Action'], ['Movies']), true)).toEqual({ rule: 'include', source: 'Movies/Action' })
  })

  test('exclude wins when a category is both included and excluded', () => {
    expect(resolveCategoryRule('Movies', rules(['Movies'], ['Movies']), true)).toEqual({ rule: 'exclude', source: 'Movies' })
  })

  test('there is no rule without an explicit state on the category or its ancestors', () => {
    expect(resolveCategoryRule('Music/Rock', rules(['Movies'], ['Movies/Action']), true)).toEqual({ rule: 'none' })
    expect(resolveCategoryRule('Movies', rules(['Movies/Action'], []), true)).toEqual({ rule: 'none' })
  })

  test('similar names are not ancestors', () => {
    expect(resolveCategoryRule('Movies2', rules(['Movies'], []), true)).toEqual({ rule: 'none' })
    expect(resolveCategoryRule('Movies2/Action', rules(['Movies'], []), true)).toEqual({ rule: 'none' })
  })

  test('ancestors are ignored when not nested', () => {
    expect(resolveCategoryRule('Movies/Action', rules(['Movies'], []), false)).toEqual({ rule: 'none' })
    expect(resolveCategoryRule('Movies/Action', rules(['Movies/Action'], []), false)).toEqual({ rule: 'include', source: 'Movies/Action' })
  })

  test('uncategorized has no ancestors', () => {
    expect(resolveCategoryRule('', rules(['Movies'], []), true)).toEqual({ rule: 'none' })
    expect(resolveCategoryRule('', rules([''], []), true)).toEqual({ rule: 'include', source: '' })
    expect(resolveCategoryRule('', rules([], ['']), true)).toEqual({ rule: 'exclude', source: '' })
  })
})

describe('helpers/categoryFilter createCategoryMatcher', () => {
  test('matches everything without any rule', () => {
    expect(matched([], [])).toEqual(CATEGORIES)
  })

  test('S1: a parent minus one of its subcategories', () => {
    expect(matched(['Movies'], ['Movies/Action'])).toEqual(['Movies', 'Movies/Drama'])
  })

  test('S2: another category plus a parent minus one of its subcategories', () => {
    expect(matched(['Music', 'Movies'], ['Movies/Action'])).toEqual(['Movies', 'Movies/Drama', 'Music', 'Music/Rock'])
  })

  test('S3: everything except one subcategory tree', () => {
    expect(matched([], ['Movies/Action'])).toEqual(['', 'Movies', 'Movies/Drama', 'Movies2', 'Music', 'Music/Rock'])
  })

  test('S4: a parent without its subcategories, by excluding each child', () => {
    expect(matched(['Movies'], ['Movies/Action', 'Movies/Drama'])).toEqual(['Movies'])
  })

  test('including a parent includes its whole subtree and nothing else', () => {
    expect(matched(['Movies'], [])).toEqual(['Movies', 'Movies/Action', 'Movies/Action/Test', 'Movies/Drama'])
  })

  test('a deeper include overrides an excluded parent', () => {
    expect(matched(['Movies/Action'], ['Movies'])).toEqual(['Movies/Action', 'Movies/Action/Test'])
    expect(matched([], ['Movies'])).toEqual(['', 'Movies2', 'Music', 'Music/Rock'])
  })

  test('uncategorized is only matched explicitly or when there are no includes', () => {
    expect(matched(['Movies'], [])).not.toContain('')
    expect(matched([''], [])).toEqual([''])
    expect(matched([], [''])).not.toContain('')
    expect(matched([], ['Movies'])).toContain('')
  })

  test('not nested: only exact categories are matched', () => {
    expect(matched(['Movies'], [], false)).toEqual(['Movies'])
    expect(matched(['Movies'], ['Movies/Action'], false)).toEqual(['Movies'])
    expect(matched([], ['Movies/Action'], false)).toEqual(CATEGORIES.filter(c => c !== 'Movies/Action'))
  })

  test('only includes of unknown categories match nothing', () => {
    expect(matched(['Nope'], [])).toEqual([])
  })

  test('answers stay the same when asked repeatedly and in any order', () => {
    const matches = createCategoryMatcher(['Movies'], ['Movies/Action'], true)
    const first = CATEGORIES.map(matches)
    expect([...CATEGORIES].reverse().map(matches).reverse()).toEqual(first)
    expect(CATEGORIES.map(matches)).toEqual(first)
  })
})

describe('helpers/categoryFilter migrateLegacyCategoryFilter', () => {
  test('turns the legacy list into includes', () => {
    expect(migrateLegacyCategoryFilter({ categoryFilter: ['tv', ''] })).toEqual({ categoryFilterInclude: ['tv', ''], categoryFilterExclude: [] })
  })

  test('keeps other fields', () => {
    expect(migrateLegacyCategoryFilter({ categoryFilter: ['tv'], other: 1 } as { categoryFilter: string[] })).toEqual({
      categoryFilterInclude: ['tv'],
      categoryFilterExclude: [],
      other: 1,
    })
  })

  test('drops the legacy list but keeps existing include and exclude lists', () => {
    expect(migrateLegacyCategoryFilter({ categoryFilter: ['old'], categoryFilterInclude: ['a'], categoryFilterExclude: ['b'] })).toEqual({
      categoryFilterInclude: ['a'],
      categoryFilterExclude: ['b'],
    })
  })

  test('an invalid legacy value becomes an empty include list', () => {
    expect(migrateLegacyCategoryFilter({ categoryFilter: undefined })).toEqual({ categoryFilterInclude: [], categoryFilterExclude: [] })
  })

  test('returns a state without a legacy list unchanged', () => {
    const state = { categoryFilterInclude: ['a'], categoryFilterExclude: [] }
    expect(migrateLegacyCategoryFilter(state)).toBe(state)
  })
})

describe('helpers/categoryFilter migrateLegacyCategoryFilter with unexpected values', () => {
  test.each([null, undefined, 'text', 12, true])('returns %j as it is', value => {
    expect(migrateLegacyCategoryFilter(value as never)).toBe(value)
  })
})

describe('helpers/categoryFilter migrateLegacyFilterPresets', () => {
  const current = { id: 'new', name: 'New', categoryFilterInclude: ['a'], categoryFilterExclude: ['a/b'] }

  test('converts the presets saved with a single category list', () => {
    const state = migrateLegacyFilterPresets({ filterPresets: [{ id: 'old', name: 'Old', categoryFilter: ['tv', ''], textFilter: 'x' }] })

    expect(state.filterPresets).toEqual([{ id: 'old', name: 'Old', textFilter: 'x', categoryFilterInclude: ['tv', ''], categoryFilterExclude: [] }])
  })

  test('leaves the presets with include and exclude lists as they are', () => {
    const state = migrateLegacyFilterPresets({ filterPresets: [current] })
    expect(state.filterPresets).toEqual([current])
  })

  test('converts only the old presets in a mixed list and keeps the order', () => {
    const state = migrateLegacyFilterPresets({ filterPresets: [{ id: 'old', categoryFilter: ['tv'] }, current] })

    expect(state.filterPresets.map((p: { id: string }) => p.id)).toEqual(['old', 'new'])
    expect(state.filterPresets[0]).toMatchObject({ categoryFilterInclude: ['tv'], categoryFilterExclude: [] })
    expect(state.filterPresets[0]).not.toHaveProperty('categoryFilter')
  })

  test('keeps the other keys of the state', () => {
    expect(migrateLegacyFilterPresets({ filterPresets: [], other: 1 })).toEqual({ filterPresets: [], other: 1 })
  })

  test('drops entries that are not objects', () => {
    const state = migrateLegacyFilterPresets({ filterPresets: [null, 'x', 3, { id: 'old', categoryFilter: ['tv'] }] })
    expect(state.filterPresets).toHaveLength(1)
    expect(state.filterPresets[0]).toMatchObject({ id: 'old', categoryFilterInclude: ['tv'] })
  })

  test.each([null, 'x', 3, {}])('drops saved presets that are not a list (%j)', filterPresets => {
    expect(migrateLegacyFilterPresets({ filterPresets, other: 1 })).toEqual({ other: 1 })
  })

  test('drops the key when it is missing', () => {
    expect(migrateLegacyFilterPresets({ other: 1 })).toEqual({ other: 1 })
  })

  test('does not change the state it is given', () => {
    const preset = { id: 'old', categoryFilter: ['tv'] }
    const state = { filterPresets: [preset] }

    migrateLegacyFilterPresets(state)

    expect(state.filterPresets[0]).toBe(preset)
    expect(preset).toEqual({ id: 'old', categoryFilter: ['tv'] })
  })
})
