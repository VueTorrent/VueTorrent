<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { toast } from 'vue3-toastify'
import { useI18nUtils } from '@/composables'
import { ConnectionStatus } from '@/constants/qbit'
import { ThemeMode } from '@/constants/vuetorrent'
import { backend } from '@/services/backend'
import { useAppStore, useDialogStore, useMaindataStore, useVueTorrentStore } from '@/stores'

const { t } = useI18nUtils()
const appStore = useAppStore()
const dialogStore = useDialogStore()
const maindataStore = useMaindataStore()
const vueTorrentStore = useVueTorrentStore()

const isAltSpeedEnabled = computed(() => !!maindataStore.serverState?.use_alt_speed_limits)
const connectionStatusIcon = computed(() => {
  switch (maindataStore.serverState?.connection_status) {
    case ConnectionStatus.CONNECTED:
      return 'mdi-check-network'
    case ConnectionStatus.FIREWALLED:
      return 'mdi-close-network'
    case ConnectionStatus.DISCONNECTED:
      return 'mdi-network-off'
    default:
      return 'mdi-help-network'
  }
})

const connectionStatusClass = computed(() => {
  switch (maindataStore.serverState?.connection_status) {
    case ConnectionStatus.CONNECTED:
      return 'text-success'
    case ConnectionStatus.DISCONNECTED:
      return 'text-error'
    case ConnectionStatus.FIREWALLED:
      return 'text-warning'
    default:
      return 'text-grey'
  }
})

const connectionStatusText = computed(() => {
  let key
  switch (maindataStore.serverState?.connection_status) {
    case ConnectionStatus.CONNECTED:
    case ConnectionStatus.FIREWALLED:
    case ConnectionStatus.DISCONNECTED:
      key = maindataStore.serverState.connection_status
      break
    default:
      key = 'unknown'
  }

  return t('navbar.side.bottom_actions.conn_status', { status: t(`constants.connectionStatus.${key}`) })
})

const backendStatusClass = computed(() => ({ pending: 'text-warning', success: 'text-success', fail: 'text-error' })[backend.status])
const backendStatusText = computed(() => t('navbar.side.bottom_actions.backend_status', { status: t(`constants.backendStatus.${backend.status}`) }))

const themeIcon = computed(() => {
  switch (vueTorrentStore.theme.mode) {
    case ThemeMode.DARK:
      return 'mdi-brightness-4'
    case ThemeMode.SYSTEM:
      return 'mdi-theme-light-dark'
    default:
      return 'mdi-brightness-7'
  }
})

async function logout() {
  await appStore.logout()

  if (vueTorrentStore.logoutUrl) {
    window.location.href = vueTorrentStore.logoutUrl
    return
  }

  await vueTorrentStore.redirectToLogin()
}

function toggleAltSpeed() {
  void appStore.toggleAlternativeMode()
}

function openConnectionStatusDialog() {
  dialogStore.createDialog(defineAsyncComponent(() => import('@/components/Dialogs/ConnectionStatusDialog.vue')))
}

function openBackendStatusDialog() {
  dialogStore.createDialog(defineAsyncComponent(() => import('@/components/Dialogs/BackendStatusDialog.vue')))
}

function openStatsDialog() {
  dialogStore.createDialog(defineAsyncComponent(() => import('@/components/Dialogs/StatsDialog.vue')))
}

function openConfirmShutdownDialog() {
  dialogStore.confirmAction({
    title: t('dialogs.shutdown.title'),
    text: t('dialogs.shutdown.content'),
    yesColor: 'error',
    onConfirm: async () => {
      if (await appStore.shutdownQbit()) {
        await appStore.setAuthStatus(false)
        await vueTorrentStore.redirectToLogin()
        toast.success(t('dialogs.shutdown.success'))
      } else {
        toast.error(t('dialogs.shutdown.error'))
      }
    },
  })
}
</script>

<template>
  <v-row no-gutters>
    <v-col class="d-flex justify-center">
      <v-tooltip :text="t('navbar.side.bottom_actions.logout')" location="top">
        <template #activator="{ props }">
          <v-btn density="comfortable" variant="plain" icon="mdi-exit-to-app" v-bind="props" @click="logout" />
        </template>
      </v-tooltip>
    </v-col>

    <v-col class="d-flex justify-center">
      <v-tooltip :text="t('navbar.side.bottom_actions.statistics')" location="top">
        <template #activator="{ props }">
          <v-btn density="comfortable" variant="plain" icon="mdi-chart-bar" v-bind="props" @click="openStatsDialog" />
        </template>
      </v-tooltip>
    </v-col>

    <v-col class="d-flex justify-center">
      <v-tooltip :text="t('navbar.side.bottom_actions.alt_speed')" location="top">
        <template #activator="{ props }">
          <v-btn
            density="comfortable"
            variant="plain"
            :color="isAltSpeedEnabled ? 'accent' : undefined"
            :icon="isAltSpeedEnabled ? 'mdi-speedometer-slow' : 'mdi-speedometer'"
            v-bind="props"
            @click="toggleAltSpeed" />
        </template>
      </v-tooltip>
    </v-col>

    <v-col class="d-flex justify-center">
      <v-tooltip :text="connectionStatusText" location="top">
        <template #activator="{ props }">
          <v-btn density="comfortable" variant="plain" :icon="connectionStatusIcon" :class="connectionStatusClass" v-bind="props" @click="openConnectionStatusDialog" />
        </template>
      </v-tooltip>
    </v-col>

    <v-col class="d-flex justify-center">
      <v-tooltip :text="backendStatusText" location="top">
        <template #activator="{ props }">
          <v-btn
            density="comfortable"
            variant="plain"
            icon="mdi-database"
            :aria-label="backendStatusText"
            :class="backendStatusClass"
            v-bind="props"
            @click="openBackendStatusDialog" />
        </template>
      </v-tooltip>
    </v-col>

    <v-col class="d-flex justify-center">
      <v-tooltip :text="t('navbar.side.bottom_actions.dark_mode', vueTorrentStore.theme.mode)" location="top">
        <template #activator="{ props }">
          <v-btn density="comfortable" variant="plain" :icon="themeIcon" v-bind="props" @click="vueTorrentStore.toggleTheme()" />
        </template>
      </v-tooltip>
    </v-col>
  </v-row>
  <v-row v-if="vueTorrentStore.isShutdownButtonVisible" no-gutters>
    <v-col class="d-flex justify-center">
      <v-tooltip :text="t('navbar.side.bottom_actions.shutdown')" location="top">
        <template #activator="{ props }">
          <v-btn block color="error" rounded="0" v-bind="props" @click="openConfirmShutdownDialog">
            <v-icon size="x-large"> mdi-power </v-icon>
          </v-btn>
        </template>
      </v-tooltip>
    </v-col>
  </v-row>
</template>
