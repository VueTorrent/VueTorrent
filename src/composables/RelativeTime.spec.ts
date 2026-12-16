import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createApp, defineComponent, effectScope, h, nextTick, ref } from 'vue'
import { useRelativeTime } from './RelativeTime'

function mountWithRelativeTime(timestamp: number) {
  let text!: ReturnType<typeof useRelativeTime>
  const app = createApp(
    defineComponent({
      setup() {
        text = useRelativeTime(timestamp)
        return () => h('span', text.value)
      },
    })
  )
  app.mount(document.createElement('div'))
  return { text, unmount: () => app.unmount() }
}

describe('composables/RelativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('formats the timestamp relative to now', () => {
    const { text, unmount } = mountWithRelativeTime(Date.now() / 1000 - 3 * 60 * 60)

    expect(text.value).toBe('3 hours ago')
    unmount()
  })

  test('refreshes without any other reactive input changing', async () => {
    const { text, unmount } = mountWithRelativeTime(Date.now() / 1000)
    expect(text.value).toBe('a few seconds ago')

    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    await nextTick()

    expect(text.value).toBe('10 minutes ago')
    unmount()
  })

  test('stops the shared clock once the last consumer unmounts', async () => {
    const first = mountWithRelativeTime(Date.now() / 1000)
    const second = mountWithRelativeTime(Date.now() / 1000)
    expect(vi.getTimerCount()).toBe(1)

    first.unmount()
    expect(vi.getTimerCount()).toBe(1)

    second.unmount()
    await nextTick()
    expect(vi.getTimerCount()).toBe(0)
  })

  test('does not describe a just-arrived timestamp as being in the future', () => {
    const timestamp = ref(Date.now() / 1000 - 60)
    const scope = effectScope()
    const text = scope.run(() => useRelativeTime(timestamp))!
    expect(text.value).toBe('a minute ago')

    // 3 s pass, which is less than the refresh interval, so the shared clock has not ticked yet
    vi.setSystemTime(new Date('2026-01-01T12:00:03Z'))
    // a poll reports activity that happened 1 s ago
    timestamp.value = Date.now() / 1000 - 1

    expect(text.value).toBe('a few seconds ago')
    scope.stop()
  })
})
