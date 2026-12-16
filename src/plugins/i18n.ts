import { createI18n } from 'vue-i18n'
import { applyLocale, bundledMessages } from '@/helpers/locale'
import { defaultLocale, fallbackLocale } from '@/locales'

const i18n = createI18n({
  legacy: false,
  locale: defaultLocale,
  fallbackLocale,
  messages: bundledMessages,
  pluralRules: {
    ru: (choice, choicesLength) => {
      if (choice === 0) {
        return 0
      }
      const teen = choice > 10 && choice < 20
      const endsWithOne = choice % 10 === 1
      if (choicesLength == 2) {
        return choice === 1 ? 0 : 1
      }
      if (choicesLength < 4) {
        return !teen && endsWithOne ? 1 : 2
      }
      if (!teen && endsWithOne) {
        return 1
      }
      if (!teen && choice % 10 >= 2 && choice % 10 <= 4) {
        return 2
      }
      return 3
    },
  },
})

/** Switch the UI language, loading its messages on demand. */
export function setI18nLocale(locale: string) {
  return applyLocale(i18n.global, locale)
}

export default i18n
