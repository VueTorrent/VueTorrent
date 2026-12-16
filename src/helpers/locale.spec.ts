import { describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { applyLocale, bundledMessages, loadLocaleMessages } from './locale'
import { LOCALES } from '@/locales'
import en from '@/locales/en.json'

function makeComposer(initial: string[] = ['en']) {
  const messages = ref<Record<string, object>>(Object.fromEntries(initial.map(l => [l, {}])))
  return {
    messages,
    setLocaleMessage: vi.fn((locale: string, msgs: object) => {
      messages.value = { ...messages.value, [locale]: msgs }
    }),
    locale: ref('en'),
  }
}

describe('locales', () => {
  test('bundles only english eagerly', () => {
    expect(Object.keys(bundledMessages)).toEqual(['en'])
    expect(bundledMessages.en).toBe(en)
  })

  test('has a loader for every locale offered in the UI', async () => {
    for (const { value } of LOCALES) {
      expect(await loadLocaleMessages(value)).toBeTypeOf('object')
    }
  })

  test('resolves to undefined for unknown locales', async () => {
    expect(await loadLocaleMessages('xx')).toBeUndefined()
  })

  test('loads missing messages before switching', async () => {
    const composer = makeComposer()

    await applyLocale(composer as never, 'fr')

    expect(composer.setLocaleMessage).toHaveBeenCalledWith('fr', expect.any(Object))
    expect(composer.locale.value).toBe('fr')
  })

  test('does not reload already loaded messages', async () => {
    const composer = makeComposer(['en', 'fr'])

    await applyLocale(composer as never, 'fr')

    expect(composer.setLocaleMessage).not.toHaveBeenCalled()
    expect(composer.locale.value).toBe('fr')
  })

  test('switches english without loading anything', async () => {
    const composer = makeComposer()
    composer.locale.value = 'fr'

    await applyLocale(composer as never, 'en')

    expect(composer.setLocaleMessage).not.toHaveBeenCalled()
    expect(composer.locale.value).toBe('en')
  })

  test('keeps the document language in sync', async () => {
    await applyLocale(makeComposer() as never, 'fr')

    expect(document.documentElement.lang).toBe('fr')
  })
})
