<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, watch } from 'vue'
import { useDisplay } from 'vuetify'
import FileTree from '@/components/Core/FileTree'
import { useSafeArea } from '@/composables'
import { useContentStore, useDialogStore } from '@/stores'
import { Torrent } from '@/types/vuetorrent'

const props = defineProps<{ torrent: Torrent; isActive: boolean }>()

const { height: deviceHeight } = useDisplay()
const { appBarHeight } = useSafeArea()
const contentStore = useContentStore()
const { timerForcedPause, isTimerActive } = storeToRefs(contentStore)
const dialogStore = useDialogStore()

const height = computed(() => {
  // 48px for the tabs and page title
  // the app bar (toolbar + safe area)
  // 12px for the padding (top and bottom)
  return deviceHeight.value - 48 * 2 - appBarHeight.value - 12 * 2
})

watch(
  () => props.isActive,
  isActive => {
    if (isActive && !timerForcedPause.value) contentStore.resumeFileTreeTimer()
    else contentStore.pauseFileTreeTimer()
  },
  {
    immediate: true,
  }
)

onBeforeUnmount(() => {
  contentStore.$reset()
})

function pause() {
  timerForcedPause.value = true
  contentStore.pauseFileTreeTimer()
}

function resume() {
  timerForcedPause.value = false
  contentStore.resumeFileTreeTimer()
}
</script>

<template>
  <v-card :height="height">
    <FileTree :tree="contentStore.tree" global-keyboard :keyboard-disabled="dialogStore.hasActiveDialog">
      <template #toolbar-append>
        <v-tooltip :text="isTimerActive ? $t('common.pause') : $t('common.resume')" location="bottom">
          <template #activator="{ props: tooltipProps }">
            <v-btn v-bind="tooltipProps" :icon="isTimerActive ? 'mdi-timer-pause' : 'mdi-timer-play'" color="primary" @click="isTimerActive ? pause() : resume()" />
          </template>
        </v-tooltip>
      </template>
    </FileTree>
  </v-card>
</template>
