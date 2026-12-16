import { afterEach, describe, expect, test, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { APP_BAR_CONTENT_HEIGHT, useSafeArea } from './SafeArea'

function mockSafeAreaTop(value: string) {
  return vi.spyOn(window, 'getComputedStyle').mockReturnValue({ paddingTop: value } as CSSStyleDeclaration)
}

/** The composable is shared, so each test uses its own scope and disposes it to get a fresh instance */
function setup() {
  const scope = effectScope()
  const result = scope.run(() => useSafeArea())!
  return { ...result, dispose: () => scope.stop() }
}

describe('composables/SafeArea', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('has no safe area when the device reserves none', () => {
    mockSafeAreaTop('0px')
    const { top, appBarHeight, dispose } = setup()

    expect(top.value).toBe(0)
    expect(appBarHeight.value).toBe(APP_BAR_CONTENT_HEIGHT)
    dispose()
  })

  test('falls back to no safe area when `env()` is not supported', () => {
    mockSafeAreaTop('')
    const { top, appBarHeight, dispose } = setup()

    expect(top.value).toBe(0)
    expect(appBarHeight.value).toBe(APP_BAR_CONTENT_HEIGHT)
    dispose()
  })

  test('extends the app bar by the safe area', () => {
    mockSafeAreaTop('59px')
    const { top, appBarHeight, dispose } = setup()

    expect(top.value).toBe(59)
    expect(appBarHeight.value).toBe(APP_BAR_CONTENT_HEIGHT + 59)
    dispose()
  })

  test('follows orientation changes', async () => {
    const style = mockSafeAreaTop('59px')
    const { top, appBarHeight, dispose } = setup()

    style.mockReturnValue({ paddingTop: '0px' } as CSSStyleDeclaration)
    window.dispatchEvent(new Event('orientationchange'))
    await nextTick()

    expect(top.value).toBe(0)
    expect(appBarHeight.value).toBe(APP_BAR_CONTENT_HEIGHT)
    dispose()
  })
})
