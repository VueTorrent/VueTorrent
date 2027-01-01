import { describe, expect, test } from 'vitest'
import { useSearchQuery } from './SearchQuery'

function identity<T>(x: T) {
  return x
}

describe('composables/SearchQuery', () => {
  test('should return all items when search query is empty', () => {
    const { results } = useSearchQuery(['foo', 'bar', 'baz'], '', identity)
    expect(results.value).toEqual(['foo', 'bar', 'baz'])
  })

  test('should return all items when search query is null', () => {
    const { results } = useSearchQuery(['foo', 'bar', 'baz'], null, identity)
    expect(results.value).toEqual(['foo', 'bar', 'baz'])
  })

  test('should return no items when search query does not match any item', () => {
    const { results } = useSearchQuery(['foo', 'bar', 'baz'], 'qux', identity)
    expect(results.value).toEqual([])
  })

  test('should return items that match search query partially', () => {
    const { results } = useSearchQuery(['foobar', 'barfoo', 'baz'], 'foo', identity)
    expect(results.value).toEqual(['foobar', 'barfoo'])
  })

  test('should return items that match search query with multiple words', () => {
    const { results } = useSearchQuery(['foo bar', 'bar foo', 'baz'], 'foo bar', identity)
    expect(results.value).toEqual(['foo bar', 'bar foo'])
  })

  test('should return items that match search query with postProcess applied', () => {
    const { results } = useSearchQuery(['foo', 'bar', 'baz'], 'foo', identity, (items: string[]) => items.map(item => item.toUpperCase()))
    expect(results.value).toEqual(['FOO'])
  })

  test('should exclude items that start with a minus sign in the search query', () => {
    const { results } = useSearchQuery(['foo', 'foobar', 'bar', 'baz'], '-foo', (item: string) => item)
    expect(results.value).toEqual(['bar', 'baz'])
  })

  test('should include items that do not start with a minus sign and exclude those that do', () => {
    const { results } = useSearchQuery(['foo', 'foobar', 'bar', 'baz'], 'foo -bar', (item: string) => item)
    expect(results.value).toEqual(['foo'])
  })

  test('should return no items when all tokens in the search query are filtered out', () => {
    const { results } = useSearchQuery(['foo', 'bar', 'baz'], '-foo -bar -baz', (item: string) => item)
    expect(results.value).toEqual([])
  })

  test('should treat a standalone minus sign as a literal dash', () => {
    const items = ['Artist - Album (2020)', 'Other Artist - Live', 'Ubuntu 24.04']
    const { results: res1 } = useSearchQuery(items, 'Artist - Album', identity)
    const { results: res2 } = useSearchQuery(items, 'ubuntu -', identity)
    const { results: res3 } = useSearchQuery(items, '-', identity)
    const { results: res4 } = useSearchQuery(items, '"-"', identity)
    const { results: res5 } = useSearchQuery(items, 'Artist - -Live', identity)
    expect(res1.value).toEqual(['Artist - Album (2020)'])
    expect(res2.value).toEqual([])
    expect(res3.value).toEqual(['Artist - Album (2020)', 'Other Artist - Live'])
    expect(res4.value).toEqual(['Artist - Album (2020)', 'Other Artist - Live'])
    expect(res5.value).toEqual(['Artist - Album (2020)'])
  })

  test('should return items when using multiple values in getter', () => {
    const item1 = { title: 'abcdef', hash: '01234' }
    const item2 = { title: 'abcdef', hash: '56789' }
    const { results: res1 } = useSearchQuery([item1, item2], 'abc', item => [item.title, item.hash])
    const { results: res2 } = useSearchQuery([item1, item2], '567', item => [item.title, item.hash])
    expect(res1.value).toEqual([item1, item2])
    expect(res2.value).toEqual([item2])
  })

  test('should match diacritics in search query', () => {
    const ITEM_WITH_MIXED_ACCENTS = 'crème brûlée'
    const ITEM_WITHOUT_ACCENTS = 'creme brulee'
    const ITEM_WITH_ACCENTS = 'áéíóú ÁÉÍÓÚ üÜ'
    const AZERTY = 'azerty'

    // Query accents with no accents
    const { results: res1 } = useSearchQuery([ITEM_WITH_MIXED_ACCENTS, AZERTY], ITEM_WITHOUT_ACCENTS, identity)
    // Query accents with accents
    const { results: res2 } = useSearchQuery([ITEM_WITH_ACCENTS, AZERTY], ITEM_WITH_ACCENTS, identity)
    // Query no accents with accents
    const { results: res3 } = useSearchQuery([ITEM_WITHOUT_ACCENTS, AZERTY], ITEM_WITH_MIXED_ACCENTS, identity)
    // Query no accents with no accents
    const { results: res4 } = useSearchQuery([AZERTY], AZERTY, identity)

    expect(res1.value).toEqual([ITEM_WITH_MIXED_ACCENTS])
    expect(res2.value).toEqual([ITEM_WITH_ACCENTS])
    expect(res3.value).toEqual([ITEM_WITHOUT_ACCENTS])
    expect(res4.value).toEqual([AZERTY])
  })

  test('should test for regex if value enclosed with slashes', () => {
    const items = ['abc123', 'def456']
    const { results } = useSearchQuery(items, '/\\d{3}/', identity)
    expect(results.value).toEqual(items)
  })

  test('should test for regex when the slashes are surrounded by whitespace', () => {
    const items = ['abc123', 'def456', 'ghi']
    const { results: res1, isRegexMatch: isRegex1 } = useSearchQuery(items, ' /\\d{3}/ ', identity)
    const { results: res2, isRegexMatch: isRegex2 } = useSearchQuery(items, '/\\d{3}/ ', identity)
    expect(res1.value).toEqual(['abc123', 'def456'])
    expect(isRegex1.value).toBe(true)
    expect(res2.value).toEqual(['abc123', 'def456'])
    expect(isRegex2.value).toBe(true)
  })

  test('should treat a lone slash as a literal search instead of an empty regex', () => {
    const items = ['a/b', 'ab', 'a//b']
    const { results: res1, isRegexMatch: isRegex1 } = useSearchQuery(items, '/', identity)
    const { results: res2, isRegexMatch: isRegex2 } = useSearchQuery(items, '//', identity)
    expect(res1.value).toEqual(['a/b', 'a//b'])
    expect(isRegex1.value).toBe(false)
    expect(res2.value).toEqual(['a//b'])
    expect(isRegex2.value).toBe(false)
  })

  test('should treat a query made only of separators as a literal search', () => {
    const items = ['foo,bar', 'foobar']
    const { results } = useSearchQuery(items, ',', identity)
    expect(results.value).toEqual(['foo,bar'])
  })

  test('invalid regex should fallback to text search', () => {
    const items = ['foo 123', 'foo [123]']
    const { results } = useSearchQuery(items, '/foo [/', identity)
    expect(results.value).toEqual(['foo [123]'])
  })

  test('should not fail with undefined values', () => {
    const items = ['test1', 'test2', undefined, 'test3']
    const { results } = useSearchQuery(items, 'test', identity)
    expect(results.value).toHaveLength(3)
  })

  test('should match entire symbol when using quotes', () => {
    const items = ['DAN DA DAN', 'DANCING']
    const { results } = useSearchQuery(items, '"DAN DA DAN"', identity)
    expect(results.value).toHaveLength(1)
  })

  test('should match a quoted dash literally', () => {
    const items = ['Movie 1080p-GROUP', 'Movie 720p GROUP', 'Movie 480p']
    const { results: res1 } = useSearchQuery(items, '"-group"', identity)
    const { results: res2 } = useSearchQuery(items, 'movie "-group"', identity)
    const { results: res3 } = useSearchQuery(items, '-"p group"', identity)
    const { results: res4 } = useSearchQuery(items, '-"-group"', identity)
    const { results: res5 } = useSearchQuery(items, '"movie" -group', identity)
    expect(res1.value).toEqual(['Movie 1080p-GROUP'])
    expect(res2.value).toEqual(['Movie 1080p-GROUP'])
    expect(res3.value).toEqual(['Movie 1080p-GROUP', 'Movie 480p'])
    expect(res4.value).toEqual(['Movie 720p GROUP', 'Movie 480p'])
    expect(res5.value).toEqual(['Movie 480p'])
  })

  test('should not mutate the original array with empty query', () => {
    const items = ['foo', 'bar', 'baz']
    const { results } = useSearchQuery(items, '', identity, items => items.sort())
    expect(results.value).toEqual(['bar', 'baz', 'foo'])
    expect(items).toEqual(['foo', 'bar', 'baz'])
  })
})
