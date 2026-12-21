import { describe, expect, test } from 'vitest'
import { compareVersions } from './misc'
import { isSubcategoriesEnabled, resolveSubcategoriesMode } from './subcategories'

function modeFor(webApi: string) {
  return resolveSubcategoriesMode(v => compareVersions(webApi, v) >= 0)
}

describe('helpers/subcategories/resolveSubcategoriesMode', () => {
  test.each([
    ['0.0.0', 'unsupported'],
    ['2.8.19', 'unsupported'],
    ['2.9.0', 'optional'],
    ['2.9.2', 'optional'],
    ['2.11.4', 'optional'],
    ['2.14.9', 'optional'],
    ['2.15.0', 'always'],
    ['2.15.1', 'always'],
    ['2.16.2', 'always'],
    ['3.0.0', 'always'],
  ])('WebAPI %s -> %s', (webApi, expected) => {
    expect(modeFor(webApi)).toBe(expected)
  })
})

describe('helpers/subcategories/isSubcategoriesEnabled', () => {
  test.each([
    ['unsupported', undefined, false],
    ['unsupported', true, false],
    ['optional', undefined, false],
    ['optional', false, false],
    ['optional', true, true],
    ['always', undefined, true],
    ['always', false, true],
    ['always', true, true],
  ] as const)('mode %s, use_subcategories %s -> %s', (mode, pref, expected) => {
    expect(isSubcategoriesEnabled(mode, pref)).toBe(expected)
  })
})
