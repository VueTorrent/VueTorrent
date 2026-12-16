import { describe, expect, test } from 'vitest'
import { reuseIfSame, reuseIfSameRecord } from './stable'

describe('helpers/stable/reuseIfSame', () => {
  test('returns the previous array when nothing changed', () => {
    const a = { id: 'a' }
    const b = { id: 'b' }
    const previous = [a, b]

    expect(reuseIfSame(previous, [a, b])).toBe(previous)
  })

  test('returns the new array when an item or the order changed', () => {
    const a = { id: 'a' }
    const b = { id: 'b' }

    // The helper compares items by reference and must hand back the new array itself, not the stale one or a copy
    const reordered = [b, a]
    expect(reuseIfSame([a, b], reordered)).toBe(reordered)

    // Same shape and content, but `b` was replaced by a different object
    const replaced = [a, { id: 'b' }]
    expect(reuseIfSame([a, b], replaced)).toBe(replaced)

    const longer = [a, b]
    expect(reuseIfSame([a], longer)).toBe(longer)
  })

  test('returns the new array when there is no previous one', () => {
    const next = [{ id: 'a' }]

    expect(reuseIfSame(undefined, next)).toBe(next)
  })
})

describe('helpers/stable/reuseIfSameRecord', () => {
  test('returns the previous record when all entries are equal', () => {
    const previous = { a: 1, b: 2 }

    expect(reuseIfSameRecord(previous, { b: 2, a: 1 })).toBe(previous)
  })

  test('returns the new record when a count changed', () => {
    const previous = { a: 1, b: 2 }
    const next = { a: 1, b: 3 }

    expect(reuseIfSameRecord(previous, next)).toBe(next)
  })

  test('returns the new record when a key appeared, disappeared or was swapped', () => {
    expect(reuseIfSameRecord({ a: 1 }, { a: 1, b: 1 })).toEqual({ a: 1, b: 1 })
    expect(reuseIfSameRecord({ a: 1, b: 1 }, { a: 1 })).toEqual({ a: 1 })
    const previous: Record<string, number> = { a: 1, b: 1 }
    const swapped: Record<string, number> = { a: 1, c: 1 }
    expect(reuseIfSameRecord(previous, swapped)).toBe(swapped)
  })

  test('returns the new record when there is no previous one', () => {
    const next = { a: 1 }

    expect(reuseIfSameRecord(undefined, next)).toBe(next)
  })
})
