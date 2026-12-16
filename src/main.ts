import { createApp } from 'vue'
import 'unfonts.css' // eslint-disable-line import-x/no-unresolved -- Import generated at build-time by unplugin-fonts Vite plugin
import './styles/styles.scss'
import Vue3Toastify from 'vue3-toastify'
import App from './App.vue'
import { jsonDeserialize } from './helpers'
import i18n, { setI18nLocale } from './plugins/i18n'
import pinia from './plugins/pinia'
import router from './plugins/router'
import toastifyOptions from './plugins/toastify'
import vuetify from './plugins/vuetify'

const app = createApp(App)

// Vue's performance marks are only useful in the devtools timeline
app.config.performance = import.meta.env.DEV

app.use(router).use(vuetify).use(i18n).use(Vue3Toastify, toastifyOptions).use(pinia)

// Languages other than English are loaded on demand: fetch the persisted one before the first render to avoid a flash of English.
// The settings store can't be used here since it needs a component context (vue-i18n's `useI18n`), so read its persisted state directly.
async function loadPersistedLanguage() {
  try {
    const persisted = localStorage.getItem('vuetorrent_webuiSettings')
    const language = persisted ? (jsonDeserialize(persisted) as { language?: unknown }).language : undefined
    if (typeof language === 'string') await setI18nLocale(language)
  } catch (error) {
    console.error('Failed to restore the persisted language', error)
  }
}
await loadPersistedLanguage()

app.mount('#app')
