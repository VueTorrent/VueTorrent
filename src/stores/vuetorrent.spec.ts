import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useVueTorrentStore } from './vuetorrent'
import { applyLocale } from '@/helpers/locale'

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }))

// The settings store needs a router, a theme and i18n to exist. Replace them by minimal stand-ins; `locale` is what the app currently displays.
const activeLocale = ref('en')
vi.mock('@/composables', () => ({
  useI18nUtils: () => ({ locale: activeLocale, t: (key: string) => key }),
}))
vi.mock('vue-router', () => ({ useRouter: () => ({}) }))
vi.mock('vuetify', () => ({ useTheme: () => ({ global: { name: ref('light') }, themes: ref({}) }) }))
vi.mock('vue3-toastify', () => ({ toast: { error: toastError } }))
vi.mock('@/helpers/locale', () => ({ applyLocale: vi.fn() }))

beforeEach(() => {
  setActivePinia(createTestingPinia({ stubActions: false }))
  activeLocale.value = 'en'
  toastError.mockClear()
  vi.mocked(applyLocale).mockReset()
})

describe('stores/vuetorrent/language', () => {
  test('keeps the selected language when it was applied', async () => {
    vi.mocked(applyLocale).mockImplementation((_composer, locale) => {
      activeLocale.value = locale
      return Promise.resolve(true)
    })
    const store = useVueTorrentStore()

    store.language = 'fr'
    await nextTick()
    await vi.waitFor(() => expect(applyLocale).toHaveBeenCalledTimes(1))

    expect(store.language).toBe('fr')
    expect(toastError).not.toHaveBeenCalled()
  })

  test('puts the previous language back and tells the user when the new one fails to load', async () => {
    // Only the load of the new language fails: going back to the one that is already loaded works
    vi.mocked(applyLocale).mockImplementation((_composer, locale) => Promise.resolve(locale === 'en'))
    const store = useVueTorrentStore()

    store.language = 'fr'
    await vi.waitFor(() => expect(store.language).toBe('en'))
    await nextTick()

    expect(store.language).toBe('en')
    expect(toastError).toHaveBeenCalledTimes(1)
    // Restoring the selection is itself a change of `language`; it must not trigger another load of the language that just failed
    expect(applyLocale).toHaveBeenCalledTimes(2)
    expect(vi.mocked(applyLocale).mock.calls.map(call => call[1])).toEqual(['fr', 'en'])
  })

  test('an older failure does not undo a more recent choice', async () => {
    let failFirst!: (applied: boolean) => void
    vi.mocked(applyLocale)
      .mockImplementationOnce(() => new Promise<boolean>(resolve => (failFirst = resolve)))
      .mockImplementation((_composer, locale) => {
        activeLocale.value = locale
        return Promise.resolve(true)
      })
    const store = useVueTorrentStore()

    store.language = 'fr'
    await nextTick()
    store.language = 'de'
    await nextTick()
    failFirst(false)
    await vi.waitFor(() => expect(applyLocale).toHaveBeenCalledTimes(2))
    await nextTick()

    expect(store.language).toBe('de')
    expect(toastError).not.toHaveBeenCalled()
  })
})
