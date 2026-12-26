<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onBeforeMount, onMounted, watch, watchEffect, onBeforeUnmount, h } from 'vue'
import { toast } from 'vue3-toastify'
import AddPanel from './components/AddPanel.vue'
import DnDZone from './components/DnDZone.vue'
import Navbar from './components/Navbar/Navbar.vue'
import Sidebar from './components/Navbar/Sidebar.vue'
import { useBackendSync, useI18nUtils, useNumberFormatter } from './composables'
import { TitleOptions } from './constants/vuetorrent'
import { formatPercent, migrateLegacyFilterPresets, migrateShareLimitSortKeys, preloadErrorCount } from './helpers'
import { backend } from './services/backend'
import {
  useAddTorrentStore,
  useAppStore,
  useChipColorStore,
  useDashboardStore,
  useDialogStore,
  useFilterPresetStore,
  useGlobalStore,
  useLogStore,
  useMaindataStore,
  usePreferenceStore,
  useSidebarStore,
  useTorrentStore,
  useVueTorrentStore,
} from './stores'
import { migrateBackendState } from './stores/sidebar'

const { t } = useI18nUtils()
const { formatSpeed } = useNumberFormatter()

const addTorrentStore = useAddTorrentStore()
const appStore = useAppStore()
const chipColorStore = useChipColorStore()
const dashboardStore = useDashboardStore()
const dialogStore = useDialogStore()
const filterPresetStore = useFilterPresetStore()
const { routerDomKey } = storeToRefs(useGlobalStore())
const logStore = useLogStore()
const maindataStore = useMaindataStore()
const { serverState } = storeToRefs(maindataStore)
const sidebarStore = useSidebarStore()
const torrentStore = useTorrentStore()
const { torrents } = storeToRefs(torrentStore)
const preferencesStore = usePreferenceStore()
const vuetorrentStore = useVueTorrentStore()
const { language, uiTitleCustom, uiTitleType } = storeToRefs(vuetorrentStore)

const backendSyncObjects = [
  useBackendSync(dashboardStore, 'vuetorrent_dashboard', {
    whitelist: ['displayMode'],
  }),
  useBackendSync(torrentStore, 'vuetorrent_torrents', {
    whitelist: ['sortCriterias'],
    migrate: migrateShareLimitSortKeys,
  }),
  useBackendSync(filterPresetStore, 'vuetorrent_filterPresets', {
    whitelist: ['filterPresets'],
    migrate: state => migrateShareLimitSortKeys(migrateLegacyFilterPresets(state)),
  }),
  useBackendSync(sidebarStore, 'vuetorrent_sidebarSettings', {
    migrate: migrateBackendState,
  }),
  useBackendSync(vuetorrentStore, 'vuetorrent_webuiSettings', {
    blacklist: ['uiTitleCustom'],
    migrate: migrateShareLimitSortKeys,
  }),
]
const chipColorSync = useBackendSync(chipColorStore, 'vuetorrent_chipColors', {
  whitelist: ['tags', 'categories'],
})

async function checkAuthentication() {
  const authStatus = appStore.fetchAuthStatus()
  const timer = setTimeout(() => {
    toast.loading(t('login.pending'), {
      toastId: 'login-pending',
      onOpen: () => {
        void authStatus.finally(() => toast.remove('login-pending'))
      },
    })
  }, 1000)
  await authStatus.finally(() => clearTimeout(timer))
}

// `toast.isActive` only turns true a few ticks after a toast is requested: remember those in between so that a burst of errors shows a single one
const openingReloadToasts = new Set<string>()

function showReloadToast(toastId: string, key: 'network_error' | 'outdated_app') {
  if (openingReloadToasts.has(toastId) || toast.isActive(toastId)) return
  openingReloadToasts.add(toastId)

  toast.error(() => h('div', { class: 'd-flex flex-column align-center ga-2' }, [h('div', t(`toast.${key}.message`)), h('button', { type: 'button' }, t(`toast.${key}.action`))]), {
    onClick: () => window.location.reload(),
    onOpen: () => openingReloadToasts.delete(toastId),
    autoClose: false,
    closeOnClick: false,
    toastId,
  })
}

function handleNetworkError() {
  showReloadToast('network-unknown-error', 'network_error')
}

function handleOutdatedApp(failedChunks: number) {
  if (failedChunks) showReloadToast('outdated-app-error', 'outdated_app')
}

function blockContextMenu(event: Event) {
  if (!event.target) return

  const targetNode = event.target as Element
  if (targetNode.closest('[data-custom-context-menu]')) {
    event.preventDefault()
    return false
  }
}

// PWA file handler
function addLaunchQueueConsumer() {
  const win = window as {
    launchQueue?: {
      setConsumer: (callback: (launchParams: { files: Readonly<FileSystemFileHandle[]>; targetURL: string }) => void) => void
    }
  }
  win.launchQueue?.setConsumer(launchParams => {
    if (launchParams.files && launchParams.files.length) {
      void Promise.all(launchParams.files.map(async file => addTorrentStore.pushTorrentToQueue(await file.getFile()))).then(dialogStore.initAndOpenAddTorrentDialog)
    }
  })
}

onBeforeMount(() => {
  vuetorrentStore.updateTheme()
  void vuetorrentStore.setLanguage(language.value)
  addLaunchQueueConsumer()

  document.addEventListener('contextmenu', blockContextMenu)
})

onMounted(() => {
  // Global error handler flag
  sessionStorage.setItem('vuetorrent_mounted', 'true')

  window.addEventListener('vuetorrent:network-unknown-error', handleNetworkError)
  watch(preloadErrorCount, handleOutdatedApp, { immediate: true })
  void checkAuthentication()
})

function warnUnsavedPreferences(e: BeforeUnloadEvent) {
  e.preventDefault()
}

watch(
  () => preferencesStore.isDirty,
  dirty => {
    if (dirty) window.addEventListener('beforeunload', warnUnsavedPreferences)
    else window.removeEventListener('beforeunload', warnUnsavedPreferences)
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warnUnsavedPreferences)
  window.removeEventListener('vuetorrent:network-unknown-error', handleNetworkError)
  document.removeEventListener('contextmenu', blockContextMenu)
})

watch(
  () => appStore.isAuthenticated,
  async isAuthenticated => {
    if (isAuthenticated) {
      maindataStore.startMaindataSync()
      await preferencesStore.fetchPreferences()

      // If the PWA file handler queued torrents before preferences were
      // ready (cold start race), open the dialog now that the form can
      // be initialized.
      if (addTorrentStore.pendingTorrentsCount > 0) {
        dialogStore.initAndOpenAddTorrentDialog()
      }

      await logStore.cleanAndFetchLogs()

      void backend.ping().then(async ok => {
        if (ok) {
          const syncObjects = [...backendSyncObjects, chipColorSync]
          const results = await Promise.allSettled(syncObjects.map(obj => obj.loadState()))
          // A record that failed to load is not watched, to not overwrite it.
          syncObjects.filter((_, i) => results[i].status === 'fulfilled').forEach(obj => obj.registerWatcher())
          chipColorStore.isAvailable = results[syncObjects.indexOf(chipColorSync)].status === 'fulfilled'
        }
      })
    } else {
      maindataStore.stopMaindataSync()
      backendSyncObjects.forEach(obj => obj.cancelWatcher())
      chipColorSync.cancelWatcher()
      chipColorStore.$reset()
    }
  },
  {
    immediate: true,
  }
)

watchEffect(() => {
  const appInstanceName = preferencesStore.preferences?.app_instance_name
  const baseName = appInstanceName && appInstanceName.length ? appInstanceName : 'VueTorrent'

  const mode = uiTitleType.value
  switch (mode) {
    case TitleOptions.GLOBAL_SPEED: {
      const dl_speed = formatSpeed({ speed: serverState.value?.dl_info_speed })
      const ul_speed = formatSpeed({ speed: serverState.value?.up_info_speed })
      document.title = `[D: ${dl_speed}, U: ${ul_speed}] ${baseName}`
      break
    }
    case TitleOptions.FIRST_TORRENT_STATUS: {
      const torrent = torrents.value.at(0)
      if (torrent) {
        const dl_speed = formatSpeed({ speed: torrent.dlspeed })
        const ul_speed = formatSpeed({ speed: torrent.upspeed })
        const progress = formatPercent(torrent.progress)
        document.title = `[D: ${dl_speed}, U: ${ul_speed}, ${progress}] ${baseName}`
      } else {
        document.title = `[N/A] ${baseName}`
      }
      break
    }
    case TitleOptions.CUSTOM:
      document.title = uiTitleCustom.value
      break
    case TitleOptions.DEFAULT:
      document.title = baseName
      break
  }
})
</script>

<template>
  <v-app class="text-noselect">
    <component :is="dialog.component" v-for="dialog in dialogStore.dialogList" :key="dialog.guid" v-bind="{ guid: dialog.guid, ...dialog.props }" />
    <Sidebar v-if="appStore.isAuthenticated" />
    <Navbar v-if="appStore.isAuthenticated" />
    <v-main>
      <router-view :key="routerDomKey" />
    </v-main>
    <AddPanel v-if="appStore.isAuthenticated" />
    <DnDZone />
  </v-app>
</template>
