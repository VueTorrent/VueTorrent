import type { Composer } from 'vue-i18n'
import en from './en.json'

type LocaleDef = { title: string; value: Locales }

export enum Locales {
  CS = 'cs',
  DE = 'de',
  EN = 'en',
  ES = 'es',
  FR = 'fr',
  HU = 'hu',
  IT = 'it',
  JA = 'ja',
  KO = 'ko',
  NL = 'nl',
  PL = 'pl',
  PT_BR = 'pt-BR',
  RO_RO = 'ro-RO',
  RU = 'ru',
  TR = 'tr',
  UK = 'uk',
  ZH_HANS = 'zh-Hans',
  ZH_HANT = 'zh-Hant',
}

export const LOCALES: LocaleDef[] = [
  { title: 'Čeština', value: Locales.CS },
  { title: 'Deutsch', value: Locales.DE },
  { title: 'English', value: Locales.EN },
  { title: 'Español', value: Locales.ES },
  { title: 'Français', value: Locales.FR },
  { title: 'Magyar', value: Locales.HU },
  { title: 'Italiano', value: Locales.IT },
  { title: '日本語', value: Locales.JA },
  { title: '한국어', value: Locales.KO },
  { title: 'Nederlands', value: Locales.NL },
  { title: 'Polski', value: Locales.PL },
  { title: 'Português (Brasil)', value: Locales.PT_BR },
  { title: 'Română (România)', value: Locales.RO_RO },
  { title: 'Русский', value: Locales.RU },
  { title: 'Türkçe', value: Locales.TR },
  { title: 'Українська', value: Locales.UK },
  { title: '简体中文', value: Locales.ZH_HANS },
  { title: '繁體中文', value: Locales.ZH_HANT },
]

/** English is bundled: it is the fallback language and must be available synchronously. Every other language is loaded on demand. */
export const messages: Partial<Record<Locales, any>> = {
  [Locales.EN]: en,
}

const localeLoaders: Record<Locales, () => Promise<{ default: any }>> = {
  [Locales.CS]: () => import('./cs.json'),
  [Locales.DE]: () => import('./de.json'),
  [Locales.EN]: () => Promise.resolve({ default: en }),
  [Locales.ES]: () => import('./es.json'),
  [Locales.FR]: () => import('./fr.json'),
  [Locales.HU]: () => import('./hu.json'),
  [Locales.IT]: () => import('./it.json'),
  [Locales.JA]: () => import('./ja.json'),
  [Locales.KO]: () => import('./ko.json'),
  [Locales.NL]: () => import('./nl.json'),
  [Locales.PL]: () => import('./pl.json'),
  [Locales.PT_BR]: () => import('./pt-BR.json'),
  [Locales.RO_RO]: () => import('./ro-RO.json'),
  [Locales.RU]: () => import('./ru.json'),
  [Locales.TR]: () => import('./tr.json'),
  [Locales.UK]: () => import('./uk.json'),
  [Locales.ZH_HANS]: () => import('./zh-Hans.json'),
  [Locales.ZH_HANT]: () => import('./zh-Hant.json'),
}

/** Fetch the messages of a locale. Resolves to `undefined` for unknown locales. */
export async function loadLocaleMessages(locale: string) {
  const loader = localeLoaders[locale as Locales]
  return loader ? (await loader()).default : undefined
}

type LocaleComposer = Pick<Composer, 'messages' | 'setLocaleMessage' | 'locale'>

/** The number of the latest language switch requested on each composer, to tell which load is still wanted when several overlap */
const latestRequest = new WeakMap<object, number>()

/**
 * Switch a composer to another language, fetching its messages first if they aren't loaded yet.
 * The previous language stays active until the new one is ready, so the UI never flashes untranslated keys.
 *
 * Switches can overlap, as loading a language takes a network request: when a later switch was requested in the meantime, this one is
 * dropped instead of overwriting it. That includes switching to a language that is already loaded, which applies right away.
 *
 * @param load how to fetch the messages of a language, replaceable to control when they arrive
 * @returns `true` when the language was applied, or when it was superseded by a more recent request; `false` when it could not be loaded
 */
export async function applyLocale(composer: LocaleComposer, locale: string, load: typeof loadLocaleMessages = loadLocaleMessages): Promise<boolean> {
  const request = (latestRequest.get(composer) ?? 0) + 1
  latestRequest.set(composer, request)

  // Read `messages` (a live ref) rather than `availableLocales`: the latter is a getter, so spreading a composer freezes it
  if (!(locale in composer.messages.value)) {
    try {
      const localeMessages = await load(locale)
      if (localeMessages) {
        // Keep the messages even if they are no longer wanted: they are free to reuse the next time this language is chosen
        composer.setLocaleMessage(locale, localeMessages)
      }
    } catch (error) {
      console.error(`Failed to load locale "${locale}", staying on "${composer.locale.value}"`, error)
      return latestRequest.get(composer) !== request
    }

    if (latestRequest.get(composer) !== request) return true
  }

  composer.locale.value = locale
  // Keep the document language in sync for screen readers and the browser's translate prompt
  if (typeof document !== 'undefined') document.documentElement.lang = locale
  return true
}

export const defaultLocale = Locales.EN
export const fallbackLocale = Locales.EN
