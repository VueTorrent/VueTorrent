import { afterEach, describe, expect, it, vi } from 'vitest'
import '../public/globalErrorHandler'

describe('window.onerror', () => {
  afterEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it.each(['ResizeObserver loop completed with undelivered notifications.', 'ResizeObserver loop limit exceeded'])('ignores %s before and after mount', message => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(window.onerror!(message, '', 0, 0)).toBe(true)
    sessionStorage.setItem('vuetorrent_mounted', 'true')
    expect(window.onerror!(message, '', 0, 0)).toBe(true)
    expect(alert).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })

  it('still reports errors that mention a ResizeObserver loop', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const message = 'Uncaught Error: ResizeObserver loop failed'

    window.onerror!(message)
    expect(alert).toHaveBeenCalledWith(expect.stringContaining(message))
    sessionStorage.setItem('vuetorrent_mounted', 'true')
    window.onerror!(message)
    expect(error).toHaveBeenCalledWith(expect.stringContaining(message))
  })
})
