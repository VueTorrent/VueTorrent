import { describe, expect, test, vi } from 'vitest'
import { nextTick, watch } from 'vue'
import { preloadErrorCount, trackPreloadErrors } from './preloadError'

function failChunk() {
  const event = new Event('vite:preloadError', { cancelable: true })
  window.dispatchEvent(event)
  return event
}

describe('preloadErrorCount', () => {
  test('keeps the failures reported before anything watches it, without cancelling them', async () => {
    trackPreloadErrors()

    // Not cancelled: Vite then rethrows the error to the code that imported the chunk
    expect(failChunk().defaultPrevented).toBe(false)

    const report = vi.fn()
    watch(preloadErrorCount, report, { immediate: true })
    expect(report).toHaveBeenCalledExactlyOnceWith(1, undefined, expect.any(Function))

    failChunk()
    await nextTick()
    expect(report).toHaveBeenLastCalledWith(2, 1, expect.any(Function))
  })
})
