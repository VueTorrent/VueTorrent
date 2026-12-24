import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ref, shallowRef } from 'vue'
import { applyLocale as applyLocaleWith } from './locale'

// Control exactly when each language "arrives", to test overlapping switches
type Gate = { resolve: (messages: object | undefined) => void; reject: (error: Error) => void }
const pending = new Map<string, Gate>()
function load(locale: string) {
  return new Promise<object | undefined>((resolve, reject) => {
    pending.set(locale, { resolve, reject })
  })
}

function makeComposer(initial: string[] = ['en']) {
  const messages = ref<Record<string, object>>(Object.fromEntries(initial.map(l => [l, {}])))
  return {
    messages,
    setLocaleMessage: vi.fn((locale: string, msgs: object) => {
      messages.value = { ...messages.value, [locale]: msgs }
    }),
    locale: shallowRef('en'),
  }
}

function applyLocale(composer: ReturnType<typeof makeComposer>, locale: string) {
  return applyLocaleWith(composer as never, locale, load)
}

beforeEach(() => {
  pending.clear()
  document.documentElement.lang = 'en'
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

describe('locales/applyLocale/overlapping switches', () => {
  test('a slow language does not overwrite a later switch to an already loaded one', async () => {
    const composer = makeComposer()
    const french = applyLocale(composer, 'fr') // still downloading
    const english = applyLocale(composer, 'en') // already loaded: applies immediately
    await english

    pending.get('fr')!.resolve({ hello: 'bonjour' })
    await french

    expect(composer.locale.value).toBe('en')
    expect(document.documentElement.lang).toBe('en')
  })

  test('the latest of two slow switches wins, whatever the order they arrive in', async () => {
    const composer = makeComposer()
    const first = applyLocale(composer, 'fr')
    const second = applyLocale(composer, 'de')

    pending.get('de')!.resolve({ hello: 'hallo' })
    await second
    expect(composer.locale.value).toBe('de')

    pending.get('fr')!.resolve({ hello: 'bonjour' })
    await first
    expect(composer.locale.value).toBe('de')
    expect(document.documentElement.lang).toBe('de')
  })

  test('keeps the messages of a superseded language so they can be reused', async () => {
    const composer = makeComposer()
    const french = applyLocale(composer, 'fr')
    await applyLocale(composer, 'en')
    pending.get('fr')!.resolve({ hello: 'bonjour' })
    await french

    expect(composer.setLocaleMessage).toHaveBeenCalledWith('fr', { hello: 'bonjour' })
  })
})

describe('locales/applyLocale/result', () => {
  test('reports success when the language was applied', async () => {
    const composer = makeComposer(['en', 'fr'])

    expect(await applyLocale(composer, 'fr')).toBe(true)
  })

  test('reports a failure when the language cannot be loaded and keeps the current one', async () => {
    const composer = makeComposer()
    composer.locale.value = 'en'
    const german = applyLocale(composer, 'de')
    pending.get('de')!.reject(new Error('network error'))

    expect(await german).toBe(false)
    expect(composer.locale.value).toBe('en')
    expect(document.documentElement.lang).toBe('en')
  })

  test('reports a failure when the language does not exist and keeps the current one', async () => {
    const composer = makeComposer()
    const unknown = applyLocale(composer, 'xx')
    pending.get('xx')!.resolve(undefined)

    expect(await unknown).toBe(false)
    expect(composer.locale.value).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(composer.setLocaleMessage).not.toHaveBeenCalled()
  })

  test('an unknown language that has been superseded is not reported as a failure', async () => {
    const composer = makeComposer()
    const unknown = applyLocale(composer, 'xx')
    await applyLocale(composer, 'en')
    pending.get('xx')!.resolve(undefined)

    expect(await unknown).toBe(true)
    expect(composer.locale.value).toBe('en')
    expect(document.documentElement.lang).toBe('en')
  })

  test('a failure that has been superseded is not reported as one', async () => {
    const composer = makeComposer()
    const german = applyLocale(composer, 'de')
    await applyLocale(composer, 'en')
    pending.get('de')!.reject(new Error('network error'))

    expect(await german).toBe(true)
    expect(composer.locale.value).toBe('en')
  })
})
