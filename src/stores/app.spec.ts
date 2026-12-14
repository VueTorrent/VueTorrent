import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { useAppStore } from './app'

beforeEach(() => {
  setActivePinia(createTestingPinia({ stubActions: false }))
})

describe('stores/app/isFeatureAvailable', () => {
  test('is available when no version is required', () => {
    const store = useAppStore()
    store.version = '0.0.0'
    expect(store.isFeatureAvailable()).toBe(true)
    expect(store.isFeatureAvailable('')).toBe(true)
  })

  test.each([
    ['5.3.0', '5.3', true],
    ['5.3.0', '5', true],
    ['5.1.0', '5.2.0', false],
    ['4.6.0', '5.0.0', false],
    ['5.0.0', '5.0.0', true],
  ])('version %s vs required %s -> %s', (current, required, expected) => {
    const store = useAppStore()
    store.version = current
    expect(store.isFeatureAvailable(required)).toBe(expected)
  })

  test.each([
    ['5.10.0', '5.3', true],
    ['5.10.0', '5.2.0', true],
    ['5.3.0', '5.10.0', false],
    ['10.0.0', '5.0.0', true],
    ['4.10.0', '4.5.0', true],
  ])('compares numerically: version %s vs required %s -> %s', (current, required, expected) => {
    const store = useAppStore()
    store.version = current
    expect(store.isFeatureAvailable(required)).toBe(expected)
  })

  test('usesQbit5 follows numeric comparison', () => {
    const store = useAppStore()
    store.version = '4.6.0'
    expect(store.usesQbit5).toBe(false)
    store.version = '5.10.0'
    expect(store.usesQbit5).toBe(true)
  })
})
