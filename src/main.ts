import { createApp } from 'vue'
import 'unfonts.css' // eslint-disable-line import-x/no-unresolved -- Import generated at build-time by unplugin-fonts Vite plugin
import './styles/styles.scss'
import Vue3Toastify from 'vue3-toastify'
import App from './App.vue'
import { jsonDeserialize, trackPreloadErrors } from './helpers'
import i18n, { setI18nLocale } from './plugins/i18n'
import pinia from './plugins/pinia'
import router from './plugins/router'
import toastifyOptions from './plugins/toastify'
import vuetify from './plugins/vuetify'

trackPreloadErrors()

const app = createApp(App)

// Vue's performance marks are only useful in the devtools timeline
app.config.performance = import.meta.env.DEV

app.use(router).use(vuetify).use(i18n).use(Vue3Toastify, toastifyOptions).use(pinia)

// Languages other than English are loaded on demand: fetch the persisted one before the first render to avoid a flash of English.
// The settings store can't be used here since it needs a component context (vue-i18n's `useI18n`), so read its persisted state directly.
// A promise chain rather than a top-level await, which would raise the minimum browser version of the whole entry module.
const LANGUAGE_STARTUP_TIMEOUT_MS = 1500

function loadPersistedLanguage() {
  const persisted = localStorage.getItem('vuetorrent_webuiSettings')
  const language = persisted ? (jsonDeserialize(persisted) as { language?: unknown }).language : undefined
  return typeof language === 'string' ? setI18nLocale(language) : Promise.resolve(true)
}

// Rendering must never depend on the language: if it takes too long or fails, show the app in English. A slow language is still applied
// when it arrives, as nothing else has been selected in the meantime.
function startupDeadline() {
  return new Promise<void>(resolve => setTimeout(resolve, LANGUAGE_STARTUP_TIMEOUT_MS))
}

Promise.race([Promise.resolve().then(loadPersistedLanguage), startupDeadline()])
  .catch(error => console.error('Failed to restore the persisted language', error))
  .finally(() => app.mount('#app'))
