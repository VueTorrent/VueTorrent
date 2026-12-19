<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { toast } from 'vue3-toastify'
import EnhancedEdition from '@/components/Settings/addons/EnhancedEdition.vue'
import Advanced from '@/components/Settings/Advanced.vue'
import Behavior from '@/components/Settings/Behavior.vue'
import BitTorrent from '@/components/Settings/BitTorrent.vue'
import Connection from '@/components/Settings/Connection.vue'
import Downloads from '@/components/Settings/Downloads.vue'
import RSS from '@/components/Settings/RSS.vue'
import Speed from '@/components/Settings/Speed.vue'
import TagsAndCategories from '@/components/Settings/TagsAndCategories.vue'
import VGeneral from '@/components/Settings/VueTorrent/General.vue'
import VSidebar from '@/components/Settings/VueTorrent/Sidebar.vue'
import VTorrentCardGrid from '@/components/Settings/VueTorrent/TorrentCard/Grid.vue'
import VTorrentCardList from '@/components/Settings/VueTorrent/TorrentCard/List.vue'
import VTorrentCardTable from '@/components/Settings/VueTorrent/TorrentCard/Table.vue'
import WebUI from '@/components/Settings/WebUI.vue'
import { useI18nUtils } from '@/composables'
import { useAppStore, useDialogStore, usePreferenceStore, useVueTorrentStore } from '@/stores'

const router = useRouter()
const { t } = useI18nUtils()
const appStore = useAppStore()
const dialogStore = useDialogStore()
const preferenceStore = usePreferenceStore()
const { keepDefaultTransitions } = storeToRefs(useVueTorrentStore())

const behaviorRef = ref<InstanceType<typeof Behavior>>()
const downloadsRef = ref<InstanceType<typeof Downloads>>()
const connectionRef = ref<InstanceType<typeof Connection>>()
const webUIRef = ref<InstanceType<typeof WebUI>>()
const advancedRef = ref<InstanceType<typeof Advanced>>()

const tabs = [
  { text: t('settings.tabs.vuetorrent.title'), value: 'vuetorrent' },
  { text: t('settings.tabs.behavior'), value: 'behavior' },
  { text: t('settings.tabs.downloads'), value: 'downloads' },
  { text: t('settings.tabs.connection'), value: 'connection' },
  { text: t('settings.tabs.speed'), value: 'speed' },
  { text: t('settings.tabs.bittorrent'), value: 'bittorrent' },
  { text: t('settings.tabs.rss'), value: 'rss' },
  { text: t('settings.tabs.webui'), value: 'webui' },
  { text: t('settings.tabs.tagsAndCategories'), value: 'tagsAndCategories' },
  { text: t('settings.tabs.advanced'), value: 'advanced' },
]

const tabsV = [
  { text: t('settings.tabs.vuetorrent.general'), value: 'general' },
  { text: t('settings.tabs.vuetorrent.torrent_card.list'), value: 'torrentCardList' },
  { text: t('settings.tabs.vuetorrent.torrent_card.grid'), value: 'torrentCardGrid' },
  { text: t('settings.tabs.vuetorrent.torrent_card.table'), value: 'torrentCardTable' },
  { text: t('settings.tabs.vuetorrent.sidebar'), value: 'sidebar' },
]

const tab = ref('vuetorrent')
const innerTabV = ref('general')

const isEnhancedEdition = computed(() => preferenceStore.preferences && Object.keys(preferenceStore.preferences).includes('public_trackers'))

async function saveSettings() {
  try {
    await preferenceStore.saveDraft()
  } catch (err) {
    toast.error(t('settings.saveError', { message: err instanceof Error ? err.message : String(err) }))
    return false
  }
  toast.success(t('settings.saveSuccess'))
  await preferenceStore.fetchPreferences().catch((err: unknown) => console.error('Failed to refetch preferences after saving', err))

  behaviorRef.value?.saveHistory()
  downloadsRef.value?.saveHistory()
  connectionRef.value?.saveHistory()
  webUIRef.value?.saveHistory()
  advancedRef.value?.saveHistory()

  if (!preferenceStore.preferences!.alternative_webui_enabled) {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations()
      for (const registration of registrations) {
        await registration.unregister()
      }
    }
    location.hash = ''
    location.reload()
  }

  return true
}

type UnsavedChoice = 'leave' | 'save' | 'discard' | 'cancel'

let pendingLeaveDecision: Promise<boolean> | undefined

function askUnsaved() {
  return new Promise<UnsavedChoice>(resolve => {
    dialogStore.createDialog(
      defineAsyncComponent(() => import('@/components/Dialogs/Confirm/UnsavedChangesDialog.vue')),
      {
        count: Object.keys(preferenceStore.diff).length,
        onLeave: () => resolve('leave'),
        onSave: () => resolve('save'),
        onDiscard: () => resolve('discard'),
        onCancel: () => resolve('cancel'),
      },
      () => resolve('cancel')
    )
  })
}

async function decideLeave() {
  const choice = await askUnsaved()
  if (choice === 'cancel') return false
  if (choice === 'discard') preferenceStore.resetDraft()
  if (choice === 'save') return await saveSettings()
  return true
}

onBeforeRouteLeave(() => {
  if (!appStore.isAuthenticated || !preferenceStore.isDirty) return true

  // A newer navigation (e.g. browser Back) supersedes the pending one, so it shares the same decision.
  pendingLeaveDecision ??= decideLeave().finally(() => {
    pendingLeaveDecision = undefined
  })
  return pendingLeaveDecision
})

function goHome() {
  void router.push({ name: 'dashboard' })
}

function handleKeyboardShortcut(e: KeyboardEvent) {
  if (dialogStore.hasActiveDialog) {
    return false
  }

  if (e.key === 'Escape') {
    goHome()
  }
}

function updateTabHandle() {
  const tabRouteParam = router.currentRoute.value.params.tab as string
  const subtabRouteParam = router.currentRoute.value.params.subtab as string
  if (tabRouteParam) {
    if (tabRouteParam === 'vuetorrent' && subtabRouteParam) {
      innerTabV.value = subtabRouteParam
    }
    tab.value = tabRouteParam
  }
}

watchEffect(() => {
  updateTabHandle()
})

onMounted(() => {
  document.addEventListener('keydown', handleKeyboardShortcut)
  updateTabHandle()
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeyboardShortcut)
})
</script>

<template>
  <div class="pa-3">
    <div class="d-flex align-center">
      <div class="text-headline-medium ml-2">
        {{ t('settings.title') }}
      </div>
      <v-spacer />
      <div class="d-flex justify-end">
        <v-btn color="accent" icon="mdi-content-save" variant="plain" @click="saveSettings" />
        <v-btn icon="mdi-close" variant="plain" @click="goHome" />
      </div>
    </div>

    <v-row class="ma-0 pa-0">
      <v-tabs v-model="tab" bg-color="primary" grow show-arrows>
        <v-tab
          v-if="isEnhancedEdition"
          value="enhancedEdition"
          :text="t('settings.tabs.addons.enhanced_edition')"
          replace
          :to="{ name: 'settings', params: { tab: 'enhancedEdition' } }" />
        <v-tab v-for="{ text, value } in tabs" :key="value" :value="value" :text="text" replace :to="{ name: 'settings', params: { tab: value } }" />
      </v-tabs>
    </v-row>

    <v-window v-model="tab" :touch="false">
      <v-window-item value="enhancedEdition" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <EnhancedEdition />
      </v-window-item>

      <v-window-item value="vuetorrent" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <v-tabs v-model="innerTabV" grow color="accent" show-arrows>
          <v-tab v-for="{ text, value } in tabsV" :key="value" :value="value" :text="text" replace :to="{ name: 'settings', params: { tab: 'vuetorrent', subtab: value } }" />
        </v-tabs>

        <v-window v-model="innerTabV" :touch="false">
          <v-window-item value="general" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
            <VGeneral />
          </v-window-item>
          <v-window-item value="torrentCardList" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
            <VTorrentCardList />
          </v-window-item>
          <v-window-item value="torrentCardGrid" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
            <VTorrentCardGrid />
          </v-window-item>
          <v-window-item value="torrentCardTable" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
            <VTorrentCardTable />
          </v-window-item>
          <v-window-item value="sidebar" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
            <VSidebar />
          </v-window-item>
        </v-window>
      </v-window-item>

      <v-window-item value="behavior" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <Behavior ref="behaviorRef" />
      </v-window-item>

      <v-window-item value="downloads" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <Downloads ref="downloadsRef" />
      </v-window-item>

      <v-window-item value="connection" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <Connection ref="connectionRef" />
      </v-window-item>

      <v-window-item value="speed" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <Speed />
      </v-window-item>

      <v-window-item value="bittorrent" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <BitTorrent />
      </v-window-item>

      <v-window-item value="rss" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <RSS />
      </v-window-item>

      <v-window-item value="webui" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <WebUI ref="webUIRef" />
      </v-window-item>

      <v-window-item value="tagsAndCategories" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <TagsAndCategories />
      </v-window-item>

      <v-window-item value="advanced" :transition="keepDefaultTransitions" :reverse-transition="keepDefaultTransitions">
        <Advanced ref="advancedRef" />
      </v-window-item>
    </v-window>
  </div>
</template>

<style scoped></style>
