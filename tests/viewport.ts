import { vi } from 'vitest'
import vuetify from '@/plugins/vuetify'

/** jsdom doesn't lay anything out, so its media queries have to be answered for Vuetify to see another window width */
export function mockViewportWidth(width: number) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    query =>
      ({
        matches: width >= Number(/min-width: (\d+)px/.exec(query)?.[1]),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as Partial<MediaQueryList> as MediaQueryList
  )
  vuetify.display.update()
}

export function restoreViewportWidth() {
  vi.mocked(window.matchMedia).mockRestore()
  vuetify.display.update()
}
