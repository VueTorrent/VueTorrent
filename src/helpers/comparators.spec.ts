import { describe } from 'vitest'
import comparators, { isObjectEqual } from './comparators'

describe('helpers/comparators', () => {
  describe('numeric', () => {
    test('asc', () => {
      const data = [3, 1, 2]
      data.sort(comparators.numeric.asc)
      expect(data).toEqual([1, 2, 3])
    })

    test('desc', () => {
      const data = [3, 1, 2]
      data.sort(comparators.numeric.desc)
      expect(data).toEqual([3, 2, 1])
    })
  })

  describe('invertedNumeric', () => {
    test('asc', () => {
      const data = [3, 1, 2]
      data.sort(comparators.invertedNumeric.asc)
      expect(data).toEqual([3, 2, 1])
    })

    test('desc', () => {
      const data = [3, 1, 2]
      data.sort(comparators.invertedNumeric.desc)
      expect(data).toEqual([1, 2, 3])
    })
  })

  describe('text', () => {
    test('asc', () => {
      const data = ['c', 'a', 'b']
      data.sort(comparators.text.asc)
      expect(data).toEqual(['a', 'b', 'c'])
    })

    test('desc', () => {
      const data = ['c', 'a', 'b']
      data.sort(comparators.text.desc)
      expect(data).toEqual(['c', 'b', 'a'])
    })
  })

  describe('boolean', () => {
    test('asc', () => {
      const data = [true, false, true]
      data.sort(comparators.boolean.asc)
      expect(data).toEqual([false, true, true])
    })

    test('desc', () => {
      const data = [true, false, true]
      data.sort(comparators.boolean.desc)
      expect(data).toEqual([true, true, false])
    })
  })

  describe('date', () => {
    test('asc', () => {
      const data = [new Date(2020, 1, 1), new Date(2019, 1, 1), new Date(2021, 1, 1)]
      data.sort(comparators.date.asc)
      expect(data).toEqual([new Date(2019, 1, 1), new Date(2020, 1, 1), new Date(2021, 1, 1)])
    })

    test('desc', () => {
      const data = [new Date(2020, 1, 1), new Date(2019, 1, 1), new Date(2021, 1, 1)]
      data.sort(comparators.date.desc)
      expect(data).toEqual([new Date(2021, 1, 1), new Date(2020, 1, 1), new Date(2019, 1, 1)])
    })
  })

  describe('textWithNumbers', () => {
    test('asc', () => {
      const data = ['a2', 'a10', 'a1']
      data.sort(comparators.textWithNumbers.asc)
      expect(data).toEqual(['a1', 'a2', 'a10'])
    })

    test('desc', () => {
      const data = ['a2', 'a10', 'a1']
      data.sort(comparators.textWithNumbers.desc)
      expect(data).toEqual(['a10', 'a2', 'a1'])
    })

    test('canonically equal prefixes do not hide the numeric chunks', () => {
      const composed = 'café'
      const decomposed = 'café'

      expect(composed.localeCompare(decomposed)).toBe(0)
      expect(comparators.textWithNumbers.asc(`${composed}2`, `${decomposed}10`)).toBeLessThan(0)
      expect(comparators.textWithNumbers.asc(`${decomposed}10`, `${composed}2`)).toBeGreaterThan(0)
    })

    test('different strings are never equal', () => {
      const composed = 'café2'
      const decomposed = 'café2'

      expect(comparators.textWithNumbers.asc('file01', 'file1')).not.toBe(0)
      expect(comparators.textWithNumbers.asc('file01', 'file1')).toBe(-comparators.textWithNumbers.asc('file1', 'file01'))
      expect(comparators.textWithNumbers.asc(composed, decomposed)).not.toBe(0)
      expect(comparators.textWithNumbers.asc(composed, decomposed)).toBe(-comparators.textWithNumbers.asc(decomposed, composed))
      expect(comparators.textWithNumbers.asc('file1', 'file1')).toBe(0)
    })

    test('distinct numeric chunks that round to the same Number take precedence over later chunks', () => {
      const smaller = 'file9007199254740992-part10'
      const larger = 'file9007199254740993-part2'

      expect(comparators.textWithNumbers.asc(smaller, larger)).toBeLessThan(0)
      expect(comparators.textWithNumbers.desc(smaller, larger)).toBeGreaterThan(0)
      expect(comparators.textWithNumbers.asc('file9999999999999999', 'file10000000000000000')).toBeLessThan(0)
    })

    test('numeric chunks too large for a float do not produce NaN', () => {
      const nines = '9'.repeat(309)
      const eights = '8'.repeat(309)

      expect(comparators.textWithNumbers.asc(`file${nines}`, `file${eights}`)).toBeGreaterThan(0)
      expect(comparators.textWithNumbers.asc(`file${eights}`, `file${nines}`)).toBeLessThan(0)
      // A longer chunk wins even when its first digit is smaller.
      expect(comparators.textWithNumbers.asc(`file1${'0'.repeat(400)}`, `file${nines}`)).toBeGreaterThan(0)
      // Equal overflowing values (differing only by a leading zero) must not
      // end the comparison either: later chunks still decide.
      expect(comparators.textWithNumbers.asc(`file0${nines}x2`, `file${nines}x10`)).toBeLessThan(0)
    })

    test('zero-padded names sort the same regardless of input order', () => {
      const data = ['file1', 'file001', 'file01', 'file2']

      for (const input of [data, [...data].reverse()]) {
        expect([...input].sort(comparators.textWithNumbers.asc)).toEqual(['file001', 'file01', 'file1', 'file2'])
      }
    })
  })

  describe('arrayNumeric', () => {
    test('asc', () => {
      const data = [[3], [1, 2], [2]]
      data.sort(comparators.arrayNumeric.asc)
      expect(data).toEqual([[1, 2], [2], [3]])
    })

    test('desc', () => {
      const data = [[3], [1, 2], [2]]
      data.sort(comparators.arrayNumeric.desc)
      expect(data).toEqual([[3], [2], [1, 2]])
    })
  })

  describe('arrayText', () => {
    test('asc', () => {
      const data = [['a'], ['a', 'b'], []]
      data.sort(comparators.arrayText.asc)
      expect(data).toEqual([[], ['a'], ['a', 'b']])
    })

    test('desc', () => {
      const data = [['a'], ['a', 'b'], []]
      data.sort(comparators.arrayText.desc)
      expect(data).toEqual([['a', 'b'], ['a'], []])
    })
  })

  describe('arrayTextStrict', () => {
    const composed = 'é'
    const decomposed = 'é'

    test('asc orders like arrayText for strings that differ', () => {
      const data = [['b'], ['a', 'b'], ['a'], []]
      data.sort(comparators.arrayTextStrict.asc)
      expect(data).toEqual([[], ['a'], ['a', 'b'], ['b']])
    })

    test('desc', () => {
      const data = [['a'], ['a', 'b'], []]
      data.sort(comparators.arrayTextStrict.desc)
      expect(data).toEqual([['a', 'b'], ['a'], []])
    })

    test('equal arrays are equal', () => {
      expect(comparators.arrayTextStrict.asc([composed, 'x'], [composed, 'x'])).toBe(0)
      expect(comparators.arrayTextStrict.asc([], [])).toBe(0)
    })

    test('canonically equal strings are not equal', () => {
      expect(composed.localeCompare(decomposed)).toBe(0)
      expect(comparators.arrayTextStrict.asc([composed], [decomposed])).not.toBe(0)
      expect(comparators.arrayTextStrict.asc([composed], [decomposed])).toBe(-comparators.arrayTextStrict.asc([decomposed], [composed]))
    })

    test('strings that differ by an ignorable character are not equal', () => {
      expect(comparators.arrayTextStrict.asc(['a'], ['a​'])).not.toBe(0)
    })

    test('the tie is broken before the next element and the length', () => {
      const data = [[composed, 'X'], [decomposed, 'Y'], [composed], [decomposed]]

      for (const input of [data, [...data].reverse()]) {
        expect([...input].sort(comparators.arrayTextStrict.asc)).toEqual([[decomposed], [decomposed, 'Y'], [composed], [composed, 'X']])
      }
    })
  })

  describe('isObjectEqual', () => {
    test('copy', () => {
      const a = { a: 1, b: 2 }
      const b = structuredClone(a)
      expect(isObjectEqual(a, b)).toBe(true)
    })

    test('keys length not equal', () => {
      const a = { a: 1, b: 2 }
      const b = { a: 1, b: 2, c: 3 }
      expect(isObjectEqual(a, b)).toBe(false)
    })

    test('shallow', () => {
      const a = { a: 1, b: 2 }
      const b = { a: 1, b: 2 }
      expect(isObjectEqual(a, b)).toBe(true)
    })

    test('not shallow', () => {
      const a = { a: 1, b: 2 }
      const b = { a: 1, b: 3 }
      expect(isObjectEqual(a, b)).toBe(false)
    })

    test('deep', () => {
      const a = { a: 1, b: { c: 2 } }
      const b = { a: 1, b: { c: 2 } }
      expect(isObjectEqual(a, b)).toBe(true)
    })

    test('not deep', () => {
      const a = { a: 1, b: { c: 2 } }
      const b = { a: 1, b: { c: 3 } }
      expect(isObjectEqual(a, b)).toBe(false)
    })

    test('null', () => {
      const a = { a: 1, b: 2 }
      expect(isObjectEqual(a, null!)).toBe(false)
      expect(isObjectEqual(null!, a)).toBe(false)
    })

    test('null on both sides', () => {
      expect(isObjectEqual({ a: null, b: { c: null } }, { a: null, b: { c: null } })).toBe(true)
      expect(isObjectEqual({ a: null }, { a: {} })).toBe(false)
      expect(isObjectEqual({ a: null }, { a: undefined })).toBe(false)
    })

    test('sets with the same values', () => {
      const a = { favourites: new Set(['name', 'size']) }
      const b = { favourites: new Set(['size', 'name']) }
      expect(isObjectEqual(a, b)).toBe(true)
    })

    test('sets with different values', () => {
      const a = { favourites: new Set(['name']) }
      const b = { favourites: new Set(['size']) }
      expect(isObjectEqual(a, b)).toBe(false)
      expect(isObjectEqual(a, { favourites: new Set(['name', 'size']) })).toBe(false)
    })

    test('maps with the same entries', () => {
      const a = {
        filters: new Map([
          ['name', 'size'],
          ['order', 'asc'],
        ]),
      }
      const b = {
        filters: new Map([
          ['order', 'asc'],
          ['name', 'size'],
        ]),
      }
      expect(isObjectEqual(a, b)).toBe(true)
    })

    test('maps with different entries', () => {
      const a = { filters: new Map([['name', 'size']]) }
      expect(isObjectEqual(a, { filters: new Map([['name', 'date']]) })).toBe(false)
      expect(isObjectEqual(a, { filters: new Map([['other', 'size']]) })).toBe(false)
      expect(
        isObjectEqual(a, {
          filters: new Map([
            ['name', 'size'],
            ['order', 'asc'],
          ]),
        })
      ).toBe(false)
    })

    test('map against a plain object or a set', () => {
      // A Map has no own enumerable keys, so the key comparison alone would call it equal to `{}` or a Set
      expect(isObjectEqual({ filters: new Map([['name', 'size']]) }, { filters: {} })).toBe(false)
      expect(isObjectEqual({ filters: {} }, { filters: new Map([['name', 'size']]) })).toBe(false)
      expect(isObjectEqual({ filters: new Map() }, { filters: new Set() })).toBe(false)
    })

    test('set against a plain object', () => {
      // A Set survives a JSON round-trip as `{}`, so the two must not compare equal
      expect(isObjectEqual({ favourites: new Set(['name']) }, { favourites: {} })).toBe(false)
      expect(isObjectEqual({ favourites: {} }, { favourites: new Set(['name']) })).toBe(false)
    })
  })
})
